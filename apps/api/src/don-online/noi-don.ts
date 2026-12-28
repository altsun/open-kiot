// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — nối đơn online với hoá đơn: lập hoá đơn thì đơn online hoàn tất trong cùng giao dịch; huỷ hoá đơn còn chờ tiền thì đơn online mở lại. Và chia đơn cho cửa hàng.
//   Khác open-ketoan: ở đó huỷ hoá đơn chờ tiền thì đơn online vẫn nằm ở Hoàn tất.
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { ONLINE_STATUS_LABEL, onlineOpen } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { type Done, lock, log, txOf } from './ghi.js';

/** Trước khi lập hoá đơn: khoá đơn online, phải còn mở và đúng cửa hàng. Hai máy cùng thu một đơn thì máy sau bị từ chối. */
export async function claimOnline(ctx: ActionContext, id: string, branch: string): Promise<void> {
  const o = await lock(ctx, id);
  if (o.waiting || o.branch !== branch) throw Errors.conflict(`Đơn online ${o.code} không thuộc cửa hàng này`, { code: 'ONLINE_BRANCH' });
  if (!onlineOpen(o.status)) throw Errors.conflict(`Đơn online ${o.code} ${ONLINE_STATUS_LABEL[o.status].toLowerCase()}: không thu tiền lần nữa`, { code: 'ONLINE_STATUS', status: o.status });
}
export async function finishOnline(ctx: ActionContext, id: string, docRef: string, saleNo: string): Promise<void> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  const from = (await sql<{ s: string }>`SELECT status AS s FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0]!.s;
  await sql`UPDATE kiot_online_order SET status = 'done', sale_id = (SELECT s.id FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef}), status_at = now(), updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx);
  await sql`UPDATE kiot_online_request SET status = 'rejected', note = 'Đơn đã hoàn tất', resolved_by = ${ctx.actor.id}, resolved_at = now() WHERE tenant_id = ${t}::bigint AND online_id = ${id}::bigint AND status = 'open'`.execute(tx);
  await log(ctx, id, 'done', 'shop', { sale_id: docRef, sale_no: saleNo, from });
}
/** Hoá đơn chờ tiền bị huỷ: đơn online về bước trước khi thu. */
export async function reopenOnline(ctx: ActionContext, docRef: string): Promise<void> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  const r = (await sql<{ id: string }>`UPDATE kiot_online_order o SET status = coalesce((SELECT e.data->>'from' FROM kiot_online_event e WHERE e.tenant_id = o.tenant_id AND e.online_id = o.id AND e.kind = 'done' ORDER BY e.id DESC LIMIT 1), 'confirmed'), sale_id = NULL, status_at = now(), updated_at = now()
    FROM kiot_sale s WHERE s.id = o.sale_id AND s.tenant_id = o.tenant_id AND o.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef} RETURNING o.id::text`.execute(tx)).rows[0];
  if (r) await log(ctx, r.id, 'reopened', 'shop', { sale_id: docRef });
}

export const branchExists = async (tx: Tx, t: string, branch: string): Promise<boolean> => (await sql`SELECT 1 FROM kiot_quay WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${branch} LIMIT 1`.execute(tx)).rows.length > 0;
export interface AutoAssign { on: boolean; by_name: string; at: string | null }
export async function autoAssign(tx: Tx, t: string): Promise<AutoAssign> {
  const r = (await sql<{ on: boolean; by_name: string; at: Date }>`SELECT is_on AS on, by_name, changed_at AS at FROM kiot_online_tu_chia WHERE tenant_id = ${t}::bigint ORDER BY id DESC LIMIT 1`.execute(tx)).rows[0];
  return r ? { ...r, at: r.at.toISOString() } : { on: false, by_name: '', at: null };
}
export async function setAutoAssign(ctx: ActionContext, on: boolean): Promise<AutoAssign> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.online:${t}`}, 0))`.execute(tx);
  if ((await autoAssign(tx, t)).on !== on) await sql`INSERT INTO kiot_online_tu_chia (tenant_id, is_on, by_id, by_name) VALUES (${t}::bigint, ${on}, ${ctx.actor.id}, ${ctx.actor.name ?? ''})`.execute(tx);
  return autoAssign(tx, t);
}
/** Đơn bot gửi vào đâu: thẳng cửa hàng bot chọn, hoặc chờ chia. Chờ chia mà cửa hàng bot gửi không có thật thì vẫn nhận, để trống cửa hàng. */
export async function placeOf(tx: Tx, t: string, branch: string | undefined, dispatch: boolean): Promise<{ branch: string; waiting: boolean; auto?: string }> {
  const ok = branch !== undefined && await branchExists(tx, t, branch);
  if (!dispatch) {
    if (!ok) throw Errors.validation(branch === undefined ? 'Gửi mã cửa hàng (branch), hoặc dispatch: true để chờ chia' : `Không có cửa hàng ${branch}`, { code: 'ONLINE_BRANCH_UNKNOWN', field: 'branch' });
    return { branch: branch!, waiting: false };
  }
  const auto = ok ? await autoAssign(tx, t) : null;
  return auto?.on ? { branch: branch!, waiting: false, auto: auto.by_name } : { branch: ok ? branch! : '', waiting: true };
}
/** Chia đơn chờ chia, hoặc chuyển đơn chưa giao sang cửa hàng khác. */
export async function assignOnline(ctx: ActionContext, id: string, branch: string, note: string): Promise<Done> {
  const tx = txOf(ctx), t = ctx.tenant.id, o = await lock(ctx, id);
  if (o.status !== 'new' && o.status !== 'confirmed') throw Errors.conflict(`Đơn ${o.code} ở bước ${ONLINE_STATUS_LABEL[o.status].toLowerCase()}: chỉ chia, chuyển đơn mới hoặc đã xác nhận`, { code: 'ONLINE_STATUS', status: o.status });
  if (!(await branchExists(tx, t, branch))) throw Errors.validation(`Không có cửa hàng ${branch}`, { code: 'ONLINE_BRANCH_UNKNOWN', field: 'branch' });
  if (!o.waiting && o.branch === branch) return { applied: false };
  await sql`UPDATE kiot_online_order SET chi_nhanh = ${branch}, waiting = false, assigned_at = now(), assigned_by_name = ${ctx.actor.name ?? ''}, assigned_auto = false, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx);
  await log(ctx, id, 'assigned', 'shop', { from: o.waiting ? '' : o.branch, to: branch, note });
  return { applied: true };
}
