// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:18 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — báo đơn vào nhóm Zalo của chi nhánh. Lệnh hoá đơn chỉ ghi việc trong giao dịch của nó; vòng nền gọi Zalo ngoài giao dịch, nên Zalo hỏng không chặn bán, in hay phát hành.
import { sql } from 'kysely';
import { eachSite } from '@bizcity/platform/core/events';
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';
import { readSale } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { inTx } from '../hoa-don/ngu-canh.js';
import { acrossShops, DUE_WORK } from '../moi-cua-hang.js';
import { CALL_TIMEOUT_MS, within } from '../hoa-don/nha-cung-cap.js';
import { readEinvoice } from '../hoa-don/xem-truoc.js';
import { billText, type TaxState } from './noi-dung.js';
import { defaultZalo, ZaloRejected, type ZaloFactory, type ZaloProvider } from './nha-cung-cap.js';

const STALE = sql`interval '90 seconds'`;
const BATCH = 20;

/** Ghi việc báo đơn của một hoá đơn bán. Chi nhánh chưa chọn nhóm hoặc chưa nối Zalo thì không ghi gì. Cùng đơn cùng trạng thái: trong hai ngày chỉ một tin. */
export async function queueBill(tx: Tx, tenantId: string, einvoiceId: string, taxState: TaxState): Promise<void> {
  if (!defaultZalo(tenantId)) return;
  await sql`INSERT INTO kiot_zalo_tin (tenant_id, einvoice_id, tax_state)
    SELECT e.tenant_id, e.id, ${taxState} FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
      JOIN kiot_zalo_nhom g ON g.tenant_id = q.tenant_id AND g.chi_nhanh = q.chi_nhanh
     WHERE e.tenant_id = ${tenantId}::bigint AND e.id = ${einvoiceId}::bigint AND e.return_id IS NULL
    ON CONFLICT (tenant_id, einvoice_id, tax_state) DO UPDATE SET state = 'queued', started_at = NULL, message = '', queued_at = now()
     WHERE kiot_zalo_tin.state NOT IN ('queued', 'sending') AND kiot_zalo_tin.queued_at < now() - interval '2 days'`.execute(tx);
}

interface Job { id: string; doc_ref: string; tax_state: TaxState; nhom: string | null }
const take = (tenantId: string) => inTx(async (tx) => {
  await sql`UPDATE kiot_zalo_tin SET state = 'unknown', message = 'Mất kết nối giữa chừng' WHERE tenant_id = ${tenantId}::bigint AND state = 'sending' AND started_at < clock_timestamp() - ${STALE}`.execute(tx);
  // nhóm đọc lúc gửi: có thể vừa đổi hoặc vừa bỏ
  return (await sql<Job>`UPDATE kiot_zalo_tin m SET state = 'sending', started_at = clock_timestamp() FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
      LEFT JOIN kiot_zalo_nhom g ON g.tenant_id = q.tenant_id AND g.chi_nhanh = q.chi_nhanh
    WHERE e.id = m.einvoice_id AND e.tenant_id = m.tenant_id AND m.id = (SELECT id FROM kiot_zalo_tin WHERE tenant_id = ${tenantId}::bigint AND state = 'queued' ORDER BY queued_at, id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING m.id::text, s.doc_ref, m.tax_state, g.nhom`.execute(tx)).rows[0] ?? null;
});
/** Dựng tin và giữ lại đúng bản đã gửi. */
const compose = (tenantId: string, j: Job, group: string) => inTx(async (tx) => {
  const text = await billText(tx, tenantId, await readSale(tx, tenantId, j.doc_ref, null), j.tax_state, (await readEinvoice(tx, tenantId, j.doc_ref))!);
  await sql`UPDATE kiot_zalo_tin SET nhom = ${group}, noi_dung = ${text} WHERE id = ${j.id}::bigint`.execute(tx);
  return text;
});
/** Dựng tin hỏng thì tin đó hỏng, không chặn tin sau; đã gọi Zalo mà không rõ kết quả thì không tự gửi lại. */
async function deliver(p: ZaloProvider, tenantId: string, j: Job, timeoutMs: number): Promise<{ state: 'sent' | 'failed' | 'unknown'; message: string }> {
  const say = (e: unknown) => (e instanceof Error ? e.message : String(e));
  if (!j.nhom) return { state: 'failed', message: 'Chi nhánh đã bỏ nhóm nhận tin' };
  let text: string;
  try { text = await compose(tenantId, j, j.nhom); } catch (e) { return { state: 'failed', message: say(e) }; }
  try { await within(timeoutMs, p.send({ group: j.nhom, text, ref: j.id })); return { state: 'sent', message: '' }; } catch (e) { return { state: e instanceof ZaloRejected ? 'failed' : 'unknown', message: say(e) }; }
}

/** Gửi các tin đang chờ của một cửa hàng. Zalo không trả lời thì dừng, tin còn lại để lượt sau. Trả số tin đã xử lý. */
export async function sendDue(tenantId: string, make: ZaloFactory = defaultZalo, timeoutMs = CALL_TIMEOUT_MS): Promise<number> {
  const siteId = currentRequest()?.siteId, id = `kiot-zalo-${tenantId}-${Date.now()}`;
  return withRequestContext({ requestId: id, correlationId: id, tenantId, ...(siteId ? { siteId } : {}) }, async () => {
    const p = make(tenantId);
    if (!p) return 0;
    for (let n = 0; n < BATCH; n++) {
      const j = await take(tenantId);
      if (!j) return n;
      const r = await deliver(p, tenantId, j, timeoutMs);
      await inTx((tx) => sql`UPDATE kiot_zalo_tin SET state = ${r.state}, message = ${r.message.slice(0, 500)} WHERE id = ${j.id}::bigint AND state = 'sending'`.execute(tx));
      if (r.state === 'unknown') return n + 1;
    }
    return BATCH;
  });
}

export async function zaloRound(make: ZaloFactory = defaultZalo, timeoutMs = CALL_TIMEOUT_MS): Promise<void> {
  const errors: unknown[] = [];
  // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tìm cửa hàng có tin chờ
  const due = await acrossShops(DUE_WORK, async (tx) => (await sql<{ t: string }>`SELECT tenant_id::text AS t FROM kiot_zalo_tin WHERE state = 'queued' OR (state = 'sending' AND started_at < clock_timestamp() - ${STALE}) GROUP BY tenant_id ORDER BY min(queued_at) LIMIT 5`.execute(tx)).rows.map((r) => r.t));
  await Promise.all(due.map((t) => sendDue(t, make, timeoutMs).catch((e: unknown) => { errors.push(e); })));
  if (errors.length) throw errors[0];
}
/** Vòng nền của runner lõi (server.ts › loops). */
export const zaloLoop = { name: 'kiot.zalo', everyMs: 5_000, run: (onSiteError: (siteId: string, err: unknown) => void): Promise<void> => eachSite(() => zaloRound(), onSiteError) };
