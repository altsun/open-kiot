// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — ghi hoá đơn vào hàng chờ, nhận việc, chốt kết quả. Mỗi đơn một bản ghi, một mã giao dịch dùng mãi.
import { sql } from 'kysely';
import { dbAfterMs } from '@bizcity/platform/core/events';
import type { Tx } from '../ban-hang/nap.js';
import { retryDelayMs } from '../ke-toan/trang-thai.js';
import type { Buyer, InvoiceItem, IssuedInvoice } from './nha-cung-cap.js';
import { E_COLS, type EinvoiceRow, type EinvoiceState } from './xem-truoc.js';

export const LEASE_MS = 90_000;
/** Chưa rõ kết quả quá số lần này thì dừng, báo người xử lý. */
export const MAX_ATTEMPTS = 6;

export interface Draft { saleId: string; /** Phiếu trả ⇒ hoá đơn điều chỉnh. */ returnId?: string; state: 'queued' | 'skipped' | 'accounting'; provider: string; buyer: Buyer; skip: string[]; lines: InvoiceItem[]; net: string; tax: string; gross: string; by: { id: string; name: string } }
/** Lập hoặc lập lại. Chỉ gọi khi bản đang có chưa phát hành và không còn chưa rõ kết quả; mã giao dịch giữ nguyên. */
export async function saveDraft(tx: Tx, tenantId: string, d: Draft): Promise<string> {
  const next = d.state === 'queued' ? 'issue' : 'none', name = d.by.name.slice(0, 200);
  return (await sql<{ id: string }>`
    INSERT INTO kiot_einvoice (tenant_id, sale_id, return_id, state, next_step, provider, buyer, skip_lines, lines, net, tax, gross, created_by, created_by_name)
    VALUES (${tenantId}::bigint, ${d.saleId}::bigint, ${d.returnId ?? null}::bigint, ${d.state}, ${next}, ${d.provider}, ${JSON.stringify(d.buyer)}::jsonb, ${d.skip}::text[], ${JSON.stringify(d.lines)}::jsonb, ${d.net}, ${d.tax}, ${d.gross}, ${d.by.id}, ${name})
    ON CONFLICT ${d.returnId ? sql`(tenant_id, return_id) WHERE return_id IS NOT NULL` : sql`(tenant_id, sale_id) WHERE return_id IS NULL`} DO UPDATE SET state = excluded.state, next_step = excluded.next_step, provider = excluded.provider, buyer = excluded.buyer, skip_lines = excluded.skip_lines, lines = excluded.lines,
      net = excluded.net, tax = excluded.tax, gross = excluded.gross, task = 'issue', code = '', message = '', attempts = 0, next_at = now(), created_by = excluded.created_by, created_by_name = excluded.created_by_name, updated_at = now()
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Gửi lại nguyên nội dung cũ: chưa có số thì phát hành (tra trước), đã có số thì chỉ gửi cơ quan thuế. */
export async function requeue(tx: Tx, id: string, state: 'queued' | 'issued'): Promise<void> {
  await sql`UPDATE kiot_einvoice SET state = ${state}, next_step = ${state === 'queued' ? 'issue' : 'cqt'}, task = 'issue', code = '', message = '', attempts = 0, next_at = now(), updated_at = now() WHERE id = ${id}::bigint`.execute(tx);
}

/** Giao lượt chạy ngầm một việc chỉ đọc bên nhà cung cấp: tra theo mã giao dịch, hoặc tra một số rồi gắn vào đơn. Không phát hành gì. */
export async function queueSearch(tx: Tx, id: string, task: 'lookup' | 'attach', attachNo = ''): Promise<void> {
  await sql`UPDATE kiot_einvoice SET state = 'queued', next_step = 'issue', task = ${task}, attach_no = ${attachNo}, code = '', message = '', attempts = 0, next_at = now(), updated_at = now() WHERE id = ${id}::bigint`.execute(tx);
}
/** Người có quyền tự ghi số hoặc ngày hoá đơn. Bỏ khoá việc đang chạy để lượt đó không ghi đè. */
export async function amend(tx: Tx, id: string, a: { no: string; date: string; state: 'done' | 'issued' | 'cqt_error' }): Promise<void> {
  await sql`UPDATE kiot_einvoice SET invoice_no = ${a.no}, invoice_date = ${a.date}::date, state = ${a.state}, next_step = ${a.state === 'issued' ? 'cqt' : 'none'}, uncertain = false, task = 'issue', code = CASE WHEN ${a.state} = 'cqt_error' THEN code ELSE '' END, message = CASE WHEN ${a.state} = 'cqt_error' THEN message ELSE '' END,
    attempts = 0, next_at = now(), lease_token = NULL, lease_until = NULL, updated_at = now() WHERE id = ${id}::bigint`.execute(tx);
}
/** Mã chứng từ khác của cửa hàng đang giữ số này; null = chưa ai giữ. Giữ khoá của số đó tới hết giao dịch: ai sắp ghi số cũng phải hỏi qua đây, nên hai bên ghi sát nhau thì người sau thấy người trước. */
export async function numberHolder(tx: Tx, tenantId: string, no: string, exceptId: string): Promise<string | null> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot_einvoice_so:${tenantId}:${no}`}, 0))`.execute(tx);
  return (await sql<{ doc_no: string }>`SELECT coalesce(r.return_no, s.sale_no) AS doc_no FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id LEFT JOIN kiot_return r ON r.id = e.return_id AND r.tenant_id = e.tenant_id
    WHERE e.tenant_id = ${tenantId}::bigint AND e.invoice_no = ${no} AND e.id <> ${exceptId}::bigint`.execute(tx)).rows[0]?.doc_no ?? null;
}

export async function writeLog(tx: Tx, tenantId: string, id: string, l: { step: 'request' | 'lookup' | 'issue' | 'cqt' | 'email'; outcome: string; code?: string; message?: string; actor?: string }): Promise<void> {
  await sql`INSERT INTO kiot_einvoice_log (tenant_id, einvoice_id, step, outcome, code, message, actor_name)
    VALUES (${tenantId}::bigint, ${id}::bigint, ${l.step}, ${l.outcome}, ${l.code ?? ''}, ${(l.message ?? '').slice(0, 500)}, ${(l.actor ?? '').slice(0, 200)})`.execute(tx);
}

export const lastMail = async (tx: Tx, id: string): Promise<{ ok: boolean; unsure: boolean; message: string } | null> =>
  (await sql<{ ok: boolean; unsure: boolean; message: string }>`SELECT outcome = 'sent' AS ok, outcome = 'unknown' AS unsure, message FROM kiot_einvoice_log WHERE einvoice_id = ${id}::bigint AND step = 'email' ORDER BY id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;

const DUE = sql`e.next_step <> 'none' AND e.next_at <= clock_timestamp() AND (e.lease_until IS NULL OR e.lease_until <= clock_timestamp())`;
export const dueTenants = async (tx: Tx): Promise<string[]> =>
  (await sql<{ t: string }>`SELECT e.tenant_id::text AS t FROM kiot_einvoice e WHERE ${DUE} GROUP BY e.tenant_id ORDER BY min(e.next_at) LIMIT 50`.execute(tx)).rows.map((r) => r.t);

export interface Claimed extends EinvoiceRow { lease: string; attempts: number; doc_no: string; quay_id: string; adjusts: { invoiceNo: string; invoiceDate: string; reason: string } | null }
export async function claim(tx: Tx, tenantId: string): Promise<Claimed | null> {
  return (await sql<Claimed>`
    UPDATE kiot_einvoice e SET lease_token = gen_random_uuid(), lease_until = ${dbAfterMs(LEASE_MS)}, updated_at = now()
      FROM kiot_sale s
     WHERE s.id = e.sale_id AND s.tenant_id = e.tenant_id
       AND e.id = (SELECT e.id FROM kiot_einvoice e WHERE e.tenant_id = ${tenantId}::bigint AND ${DUE} ORDER BY e.next_at, e.id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING ${E_COLS}, e.lease_token::text AS lease, e.attempts, coalesce((SELECT r.return_no FROM kiot_return r WHERE r.id = e.return_id), s.sale_no) AS doc_no,
      coalesce((SELECT r.quay_id FROM kiot_return r WHERE r.id = e.return_id), s.quay_id)::text AS quay_id,
      (SELECT jsonb_build_object('invoiceNo', o.invoice_no, 'invoiceDate', to_char(o.invoice_date, 'YYYY-MM-DD'), 'reason', r.reason) FROM kiot_return r JOIN kiot_einvoice o ON o.tenant_id = r.tenant_id AND o.sale_id = r.sale_id AND o.return_id IS NULL WHERE r.id = e.return_id) AS adjusts`.execute(tx)).rows[0] ?? null;
}

/** Đánh dấu CHƯA RÕ trước khi gọi phát hành: tiến trình chết giữa chừng thì lần sau tra trước, không phát hành thêm. */
export const markIssuing = async (tx: Tx, c: Claimed): Promise<boolean> =>
  Number((await sql`UPDATE kiot_einvoice SET uncertain = true, sent_count = sent_count + 1, updated_at = now() WHERE id = ${c.id}::bigint AND lease_token = ${c.lease}::uuid`.execute(tx)).numAffectedRows ?? 0) === 1;

export type Result = { kind: 'issued'; inv: IssuedInvoice; /** Cần người xem nhưng không chặn. */ warn?: string } | { kind: 'tax_accepted' } | { kind: 'rejected'; code: string; message: string } | { kind: 'unknown'; message: string } | { kind: 'stopped'; state: 'accounting' | 'issue_error' | 'cqt_error'; code?: string; message: string };
interface Next { state: EinvoiceState; step: 'none' | 'issue' | 'cqt'; uncertain: boolean; code?: string; message?: string; inv?: IssuedInvoice; delayMs?: number }
export function nextOf(c: Pick<Claimed, 'next_step' | 'attempts' | 'uncertain' | 'task'>, r: Result, rnd = Math.random()): Next {
  const cqt = c.next_step === 'cqt';
  switch (r.kind) {
    case 'issued': return { state: r.inv.taxAccepted ? 'done' : 'issued', step: r.inv.taxAccepted ? 'none' : 'cqt', uncertain: false, inv: r.inv, ...(r.warn ? { code: 'AMOUNT_DIFF', message: r.warn } : {}) };
    case 'tax_accepted': return { state: 'done', step: 'none', uncertain: false };
    case 'rejected': return { state: cqt ? 'cqt_error' : 'issue_error', step: 'none', uncertain: c.task === 'attach' && c.uncertain, code: r.code, message: r.message };
    case 'stopped': return { state: r.state, step: 'none', uncertain: false, code: r.code ?? 'ISSUER_CHANGED', message: r.message };
    case 'unknown': {
      const n = c.attempts + 1, stay = { uncertain: cqt ? false : c.task === 'issue' || c.uncertain, code: 'UNAVAILABLE', message: r.message };
      if (n >= MAX_ATTEMPTS) return { ...stay, state: cqt ? 'cqt_error' : 'issue_error', step: 'none' };
      return { ...stay, state: cqt ? 'issued' : 'queued', step: cqt ? 'cqt' : 'issue', delayMs: retryDelayMs(n, rnd) };
    }
  }
}

/** Chốt một lượt. null = đã mất việc cho tiến trình khác, không ghi gì; không thì trả đúng những gì đã ghi. */
// [2026-12-27 09:10 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — số nhà cung cấp trả đã có người tự ghi ở chứng từ khác: dừng ở lỗi. Hoá đơn này có thật nên giữ là chưa rõ: gửi lại chỉ tra, không phát hành thêm, không cho sửa nội dung.
export async function settle(tx: Tx, tenantId: string, c: Claimed, next: Next): Promise<Next | null> {
  const no = next.inv?.invoiceNo, holder = no ? await numberHolder(tx, tenantId, no, c.id) : null;
  const n: Next = holder === null ? next : { state: 'issue_error', step: 'none', uncertain: c.task === 'issue' || c.task === 'lookup' || c.uncertain, code: 'INVOICE_NO_USED', message: `Hoá đơn ${no} đang ghi ở chứng từ ${holder}: sửa số ở ${holder} rồi gửi lại` };
  const r = await sql`UPDATE kiot_einvoice SET state = ${n.state}, next_step = ${n.step}, uncertain = ${n.uncertain}, code = ${n.code ?? ''}, message = ${(n.message ?? '').slice(0, 500)},
      invoice_no = coalesce(${n.inv?.invoiceNo ?? null}::text, invoice_no), invoice_date = coalesce(${n.inv?.invoiceDate ?? null}::date, invoice_date),
      attempts = ${n.delayMs === undefined ? 0 : c.attempts + 1}, next_at = ${dbAfterMs(n.delayMs ?? 0)}, lease_token = NULL, lease_until = NULL, updated_at = now()
    WHERE id = ${c.id}::bigint AND lease_token = ${c.lease}::uuid`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1 ? n : null;
}
