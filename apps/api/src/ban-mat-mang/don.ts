// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:54 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — gửi bù đơn lập lúc mất mạng và tra đơn theo khoá ý định. Gửi lại bao nhiêu lần cũng chỉ một đơn, kể cả khi đơn đó đã chốt bằng đường có mạng.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { assertCounterStaff, quayBranch, type Tx } from '../ban-hang/nap.js';
import { money } from '../ban-hang/doc.js';
import { BASE } from './cong-tac.js';
import { INTENT, submitIn, submitOut } from './khuon.js';
import { bodyHash, recordOffline } from './nhan-don.js';
import { hold } from './phieu-in.js';
import { lockIntent } from './y-dinh.js';

type Out = z.infer<typeof submitOut>;
interface Row { intent_key: string; sale_id: string; sale_no: string; version: number; total: string; ca_id: string | null; created_at: Date; created_by: string; created_by_name: string; quay: string; body_hash: string | null; printed_no: string | null; received_at: Date | null; sent_by: string | null; sent_by_name: string | null; seller_unverified: boolean | null; reasons: Out['reasons'] | null; review_status: Out['review_status'] | null }
async function read(tx: Tx, t: string, key: string): Promise<Row | null> {
  return (await sql<Row>`SELECT s.intent_key, s.doc_ref AS sale_id, s.sale_no, s.version, s.total::text, s.created_at, s.created_by, s.created_by_name, q.code AS quay,
      (SELECT c.id::text FROM kiot_ca c WHERE c.tenant_id = s.tenant_id AND c.quay_id = s.quay_id AND c.opened_at <= s.created_at AND (c.closed_at IS NULL OR c.closed_at >= s.created_at) ORDER BY c.opened_at DESC LIMIT 1) AS ca_id,
      d.body_hash, s.printed_no, d.received_at, d.sent_by, d.sent_by_name, d.seller_unverified, d.reasons, d.review_status
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id LEFT JOIN kiot_don_mat_mang d ON d.tenant_id = s.tenant_id AND d.sale_id = s.id
   WHERE s.tenant_id = ${t}::bigint AND s.intent_key = ${key}`.execute(tx)).rows[0] ?? null;
}
const view = (r: Row, replayed: boolean): Out => ({
  intent_key: r.intent_key, sale_id: r.sale_id, sale_no: r.sale_no, printed_no: r.printed_no ?? r.sale_no, version: r.version, total: money(r.total), ca_id: r.ca_id, received_at: (r.received_at ?? r.created_at).toISOString(),
  cashier: { id: r.created_by, name: r.created_by_name }, sent_by: { id: r.sent_by ?? r.created_by, name: r.sent_by_name ?? r.created_by_name }, seller_unverified: r.seller_unverified ?? false,
  outcome: r.body_hash === null ? 'already_recorded' : r.reasons!.length ? 'pending_approval' : 'posted', replayed, reasons: r.reasons ?? [], review_status: r.review_status ?? '',
});
/** Đơn đã ghi bằng đường có mạng nhưng khách cầm phiếu số khác: nhớ số đó, chỉ lần đầu. */
const keepPrintedNo = async (tx: Tx, t: string, docRef: string, no: string): Promise<boolean> =>
  (await sql`UPDATE kiot_sale SET printed_no = ${no} WHERE tenant_id = ${t}::bigint AND doc_ref = ${docRef} AND printed_no IS NULL AND sale_no <> ${no} RETURNING id`.execute(tx)).rows.length > 0;
const branchOf = (ctx: ActionContext, quay: string) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, quay);

export const offlineSubmitAction = defineAction({
  id: 'kiot.offline.submit', title: 'Gửi bù đơn bán lập lúc mất mạng', permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
  input: submitIn, output: submitOut, expose: { http: { method: 'POST', path: `${BASE}/don` }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => branchOf(ctx, i.cart.quay),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (_i, o) => o.sale_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, hash = bodyHash(i);
    await assertCounterStaff(tx, t, i.cart.quay, ctx.actor.id);
    const done = (await lockIntent(tx, t, i.intent_key)) && (await read(tx, t, i.intent_key));
    if (done) {
      if (done.quay !== i.cart.quay || (done.body_hash !== null && done.body_hash !== hash)) throw hold('OFFLINE_KEY_REUSED', `Khoá này đã ghi thành đơn ${done.sale_no} với nội dung khác`, 409, { sale_id: done.sale_id, sale_no: done.sale_no });
      if (done.body_hash === null && (await keepPrintedNo(tx, t, done.sale_id, i.printed_no))) done.printed_no = i.printed_no;
      return view(done, true);
    }
    await recordOffline(ctx, i, hash);
    return view((await read(tx, t, i.intent_key))!, false);
  },
});

export const offlineFindAction = defineAction({
  id: 'kiot.offline.find', title: 'Tra đơn theo khoá ý định', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), intent_key: INTENT }), output: submitOut, expose: { http: { method: 'GET', path: `${BASE}/don/theo-khoa` }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => branchOf(ctx, i.quay),
  async handler(ctx, i) {
    const r = await read(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.intent_key);
    if (!r || r.quay !== i.quay) throw Errors.notFound('đơn của khoá này');
    return view(r, true);
  },
});
