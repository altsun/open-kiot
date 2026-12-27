// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:44 PM Johnny Chu - Chu Hoàng Anh] L4-NH — tài khoản nhận tiền của từng hình thức ở một chi nhánh, theo khai báo hiện tại.
import { sql } from 'kysely';
import { findQrBank } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

/** Khai cho chi nhánh, rồi khai chung; riêng QR chưa khai thì lấy tài khoản ở Cấu hình QR đã duyệt của chi nhánh. */
export async function taiKhoanThu(tx: Tx, t: string, cn: string): Promise<ReadonlyMap<string, string>> {
  const out = new Map<string, string>();
  const qr = (await sql<{ bank_bin: string; account_number: string }>`SELECT bank_bin, account_number FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn} AND status = 'approved'`.execute(tx)).rows[0];
  if (qr?.account_number) out.set('QR', `${findQrBank(qr.bank_bin)?.name ?? ''} ${qr.account_number}`.trim());
  const { rows } = await sql<{ hinh_thuc: string; tai_khoan: string }>`SELECT hinh_thuc, tai_khoan FROM kiot_tai_khoan_thu WHERE tenant_id = ${t}::bigint AND chi_nhanh IN ('', ${cn}) ORDER BY chi_nhanh`.execute(tx);
  for (const r of rows) out.set(r.hinh_thuc, r.tai_khoan.trim());
  return out;
}
