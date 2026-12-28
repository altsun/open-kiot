// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — quay lại chờ duyệt (bên gửi) và khôi phục phiếu bị từ chối (bên nhận). ADAPT open-pos@104b3075:functions/class-tgs-pos-internal-transfer-service.php restore(), unapprove(): Open POS hỏi một mật khẩu dùng chung, Kiot hỏi quyền của tài khoản.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { defineAction } from '@bizcity/platform/core/actions';
import { assertStep, planReceipt, planReturn } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { chuyenKhoXuatAction, ghi, mo, post, rule, TransferRef, viec, xong } from './actions.js';
import { boXuat, nhan, xuatLai } from './ghi.js';
import { conTra, dauGui, dauNhan, dongQty, loadPhieu, thucNhan } from './nap.js';
import { z } from 'zod';

const ref = z.object({ transfer_ref: TransferRef });

export const chuyenKhoBoXuatAction = defineAction({
  id: 'kiot.transfer.unship', title: 'Đưa phiếu chuyển kho đã xuất, chưa nhận về chờ duyệt', permission: chuyenKhoXuatAction.permission, ...ghi, input: ref, expose: post('/bo-xuat'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'unship', dauGui);
    await boXuat(v, p);
    return xong(ctx, v, i.transfer_ref, 'unshipped', 'out');
  },
});

/** Phiếu gốc của phiếu trả, khoá trước phiếu trả như mọi lệnh đi từ phiếu gốc. */
async function khoaGoc(tx: Tx, t: string, transferRef: string) {
  const g = (await sql<{ g: string | null }>`SELECT return_of AS g FROM kiot_chuyen_kho WHERE tenant_id = ${t}::bigint AND transfer_ref = ${transferRef}`.execute(tx)).rows[0]?.g;
  return g ? loadPhieu(tx, t, g, true) : null;
}

export const chuyenKhoKhoiPhucAction = defineAction({
  id: 'kiot.transfer.restore', title: 'Khôi phục phiếu chuyển kho đã từ chối nhận: nhận lại đủ hàng', permission: 'kiot:chuyen-kho-huy', ...ghi, input: ref, expose: post('/khoi-phuc'),
  async handler(ctx, i) {
    const v = await viec(ctx), goc = await khoaGoc(v.tx, v.t, i.transfer_ref), p = await mo(ctx, v, i.transfer_ref, 'restore', dauNhan);
    if (goc) { // trong lúc phiếu trả bị từ chối, phần hàng đó có thể đã trả bằng phiếu khác
      rule(() => { assertStep(goc.status, 'return'); planReturn(dongQty(goc), thucNhan(goc), goc.returns.filter(conTra).flatMap((r) => r.lines), dongQty(p)); });
    }
    await xuatLai(v, p);
    await xong(ctx, v, i.transfer_ref, 'shipped', 'in', { restored: true });
    const q = await loadPhieu(v.tx, v.t, i.transfer_ref);
    if (q.status !== 'shipped') throw Errors.conflict('Phiếu không khôi phục được', { code: 'TRANSFER_STATE' });
    const n = await nhan(v, q, planReceipt(dongQty(q), [], []), 'received', '');
    return xong(ctx, v, i.transfer_ref, 'received', 'in', { receipt: n });
  },
});
