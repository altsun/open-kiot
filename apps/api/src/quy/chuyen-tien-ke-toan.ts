// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:37 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — hai cửa cho Kế toán (Lane 3 gọi, quyền kiot:quy-ke-toan chỉ cấp cho khoá máy, không vai nào của cửa hàng có):
//   kiot.quy.danh-muc: chép danh mục chi nhánh / ngân hàng / lý do; loại nào gửi thì thay cả loại đó, mã vắng mặt ⇒ ngưng dùng.
//   kiot.quy.chuyen-tien.xac-nhan: Kế toán đã nhận tiền (hoặc bỏ xác nhận) của đúng bản phiếu; sau đó cửa hàng không sửa được nữa.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { loadCatalog, loadPhieu, viewPhieu, type CatalogKind, type Muc } from './chuyen-tien-nap.js';
import { phieuOut, TransferRef } from './chuyen-tien.js';

const MucIn = (ma: RegExp) => z.array(z.object({ code: z.string().regex(ma), name: z.string().trim().min(1).max(200) })).max(5000)
  .refine((xs) => new Set(xs.map((x) => x.code.toUpperCase())).size === xs.length, 'Mã trùng trong danh mục').optional();
const MA = /^\S{1,40}$/;

export interface CatalogInput { branch?: Muc[]; bank?: Muc[]; reason_payment?: Muc[]; reason_receipt?: Muc[] }
/** Loại nào có thì thay cả loại đó. Dùng chung cho API và vòng kéo từ Kế toán (ke-toan/keo-ve.ts). */
export async function saveCatalog(tx: Tx, t: string, who: string, input: CatalogInput): Promise<void> {
  for (const [kind, list] of Object.entries(input) as [CatalogKind, Muc[] | undefined][]) {
    if (!list) continue;
    await sql`UPDATE kiot_ke_toan_danh_muc SET active = false, updated_by = ${who}, updated_at = now()
      WHERE tenant_id = ${t}::bigint AND kind = ${kind} AND active AND NOT (code = ANY(${list.map((x) => x.code)}::text[]))`.execute(tx);
    await sql`INSERT INTO kiot_ke_toan_danh_muc (tenant_id, kind, code, name, updated_by)
      SELECT ${t}::bigint, ${kind}, c, n, ${who} FROM unnest(${list.map((x) => x.code)}::text[], ${list.map((x) => x.name)}::text[]) AS u(c, n)
      ON CONFLICT (tenant_id, kind, code) DO UPDATE SET name = EXCLUDED.name, active = true, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(tx);
  }
}

export interface Confirmation { transfer_ref: string; version: number; valid: boolean; confirmed_by: string; confirmed_at: string }
/** Ghi xác nhận cho đúng bản phiếu. 'stale' = phiếu đã có bản khác, không ghi gì. */
export async function setConfirmation(tx: Tx, t: string, who: string, i: Confirmation, emit: (type: string, data: Record<string, unknown>) => Promise<unknown>): Promise<'done' | 'same' | 'stale'> {
  const p = await loadPhieu(tx, t, i.transfer_ref, true);
  if (p.version !== i.version) return 'stale';
  if (i.valid === !!p.confirmed_at) return 'same';
  await sql`UPDATE kiot_quy_chuyen SET confirmed_by = ${i.valid ? i.confirmed_by : null}, confirmed_at = ${i.valid ? i.confirmed_at : null}::timestamptz, updated_by = ${who}, updated_at = now()
    WHERE tenant_id = ${t}::bigint AND transfer_ref = ${i.transfer_ref}`.execute(tx);
  await emit(i.valid ? 'kiot.cash-transfer.confirmed' : 'kiot.cash-transfer.unconfirmed', { transfer_ref: i.transfer_ref, version: p.version, by: i.confirmed_by, at: i.confirmed_at });
  return 'done';
}

export const danhMucAction = defineAction({
  id: 'kiot.quy.danh-muc', title: 'Nhận danh mục chi nhánh, ngân hàng, lý do từ Kế toán',
  permission: 'kiot:quy-ke-toan', effect: 'write', idempotency: 'natural', sideEffects: ['settings'],
  input: z.object({ branch: MucIn(/^[A-Z0-9_.-]{1,20}$/), bank: MucIn(MA), reason_payment: MucIn(MA), reason_receipt: MucIn(MA) }),
  output: z.object({ branch: z.number(), bank: z.number(), reason_payment: z.number(), reason_receipt: z.number() }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/quy/danh-muc' }, mcp: false, ai: 'deny' },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    await saveCatalog(tx, t, ctx.actor.id, input);
    const dm = await loadCatalog(tx, t);
    return { branch: dm.branch.length, bank: dm.bank.length, reason_payment: dm.reason_payment.length, reason_receipt: dm.reason_receipt.length };
  },
});

export const chuyenTienXacNhanAction = defineAction({
  id: 'kiot.quy.chuyen-tien.xac-nhan', title: 'Kế toán xác nhận đã nhận tiền của phiếu chuyển tiền',
  permission: 'kiot:quy-ke-toan', effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
  input: z.object({ transfer_ref: TransferRef, version: z.number().int().min(1), valid: z.boolean().default(true).describe('false = bỏ xác nhận'),
    confirmed_by: z.string().trim().min(1).max(200), confirmed_at: z.string().datetime({ offset: true }) }),
  output: phieuOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/chuyen-tien/xac-nhan' }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    if (await setConfirmation(tx, t, ctx.actor.id, i, (type, data) => ctx.events.emit(type, data, { subject: i.transfer_ref })) === 'stale') {
      throw Errors.conflict('Xác nhận cho bản cũ của phiếu', { code: 'VERSION_STALE', version: (await loadPhieu(tx, t, i.transfer_ref)).version });
    }
    const q = await loadPhieu(tx, t, i.transfer_ref);
    return viewPhieu(q, await loadCatalog(tx, t), q.from_code);
  },
});
