// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 09:04 AM Johnny Chu - Chu Hoàng Anh] L3-THU-NGOAI-GD — gửi hoá đơn cho khách. Người bán bấm gửi thì chỉ ghi việc; vòng nền gọi nhà cung cấp ngoài giao dịch rồi ghi nhật ký. Không rõ kết quả thì không tự gửi lại: khách nhận hai thư là do ta.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { writeLog } from './ghi.js';
import { inTx } from './ngu-canh.js';
import { InvoiceRejected, type InvoiceProvider } from './nha-cung-cap.js';

/** Dài hơn hẳn hạn chờ một lời gọi (CALL_TIMEOUT_MS). */
const STALE = sql`interval '90 seconds'`;
const UNSURE = 'chưa rõ thư đã đi chưa, hỏi khách trước khi gửi lại';

export async function queueMail(tx: Tx, tenantId: string, einvoiceId: string, emails: readonly string[], actor: string): Promise<void> {
  await sql`INSERT INTO kiot_einvoice_mail (tenant_id, einvoice_id, emails, actor_name) VALUES (${tenantId}::bigint, ${einvoiceId}::bigint, ${[...emails]}::text[], ${actor.slice(0, 200)})`.execute(tx);
}
/** Địa chỉ của các thư còn đang gửi; trống = không còn thư nào. */
export const mailingOf = async (tx: Tx, einvoiceId: string): Promise<string> =>
  (await sql<{ e: string }>`SELECT coalesce(string_agg(array_to_string(emails, ', '), ', ' ORDER BY id), '') AS e FROM kiot_einvoice_mail WHERE einvoice_id = ${einvoiceId}::bigint AND state IN ('queued', 'sending')`.execute(tx)).rows[0]!.e;
export const mailTenants = async (tx: Tx): Promise<string[]> =>
  (await sql<{ t: string }>`SELECT tenant_id::text AS t FROM kiot_einvoice_mail WHERE state = 'queued' OR (state = 'sending' AND started_at < clock_timestamp() - ${STALE}) GROUP BY tenant_id ORDER BY min(id) LIMIT 50`.execute(tx)).rows.map((r) => r.t);

/** Gọi nhà cung cấp gửi; trả kết quả để ghi nhật ký, không ném. */
export async function mailOut(p: InvoiceProvider, invoiceNo: string, to: readonly string[]): Promise<{ outcome: 'sent' | 'failed' | 'unknown'; code?: string; message: string }> {
  const list = to.join(', ');
  try { await p.email(invoiceNo, to); return { outcome: 'sent', message: list }; } catch (e) {
    return e instanceof InvoiceRejected ? { outcome: 'failed', code: e.code, message: `${list}: ${e.message}` } : { outcome: 'unknown', code: 'UNAVAILABLE', message: `${list}: ${UNSURE}` };
  }
}

interface MailJob { id: string; einvoice_id: string; emails: string[]; actor_name: string; invoice_no: string; provider: string; done: boolean }
const take = (tenantId: string) => inTx(async (tx) => {
  for (const x of (await sql<{ einvoice_id: string; emails: string[]; actor_name: string }>`UPDATE kiot_einvoice_mail SET state = 'unknown' WHERE tenant_id = ${tenantId}::bigint AND state = 'sending' AND started_at < clock_timestamp() - ${STALE}
    RETURNING einvoice_id::text, emails, actor_name`.execute(tx)).rows) await writeLog(tx, tenantId, x.einvoice_id, { step: 'email', outcome: 'unknown', code: 'INTERRUPTED', message: `${x.emails.join(', ')}: ${UNSURE}`, actor: x.actor_name });
  // số và trạng thái đọc lúc gửi: số có thể vừa được sửa
  return (await sql<MailJob>`UPDATE kiot_einvoice_mail m SET state = 'sending', started_at = clock_timestamp() FROM kiot_einvoice e
    WHERE e.id = m.einvoice_id AND e.tenant_id = m.tenant_id AND m.id = (SELECT id FROM kiot_einvoice_mail WHERE tenant_id = ${tenantId}::bigint AND state = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING m.id::text, m.einvoice_id::text, m.emails, m.actor_name, e.invoice_no, e.provider, e.state = 'done' AS done`.execute(tx)).rows[0] ?? null;
});

/** Gửi hết thư đang chờ của một cửa hàng. Nhà cung cấp không trả lời thì dừng, thư còn lại để lượt sau. */
export async function sendMails(tenantId: string, p: InvoiceProvider, max = 20): Promise<number> {
  for (let n = 0; n < max; n++) {
    const m = await take(tenantId);
    if (!m) return n;
    const r = !m.done || !m.invoice_no || p.name !== m.provider ? { outcome: 'failed' as const, code: 'EINVOICE_NOT_DONE', message: `${m.emails.join(', ')}: hoá đơn không còn ở trạng thái gửi được` } : await mailOut(p, m.invoice_no, m.emails);
    await inTx(async (tx) => {
      const mine = await sql`UPDATE kiot_einvoice_mail SET state = ${r.outcome} WHERE id = ${m.id}::bigint AND state = 'sending'`.execute(tx);
      if (Number(mine.numAffectedRows ?? 0)) await writeLog(tx, tenantId, m.einvoice_id, { step: 'email', ...r, actor: m.actor_name });
    });
    if (r.outcome === 'unknown') return n + 1;
  }
  return max;
}
