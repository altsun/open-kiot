// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — MODEL khai loại voucher giấy: gọi thực thể kiot.voucher-giay của máy chủ (retail.shop-voucher R08, R09); ở đây chỉ kiểm sớm để chỉ đúng ô phải sửa.
import type { KeyedCall } from '../http';
import { readMoney, sign, type Fmt } from '../sale/money';

export interface PaperBody { ma: string; ten: string; menh_gia: string; hinh_thuc_kt: string; chi_nhanh: string; dang_dung: boolean }
export interface PaperType extends PaperBody { id: string }

export const paperAdminApi = (call: KeyedCall) => ({
  list: async (): Promise<PaperType[]> => ((await call('kiot.voucher-giay.list', { limit: '200' }, { timeoutMs: 15_000 })) as { data: PaperType[] }).data,
  /** Giữ nguyên `key` khi gửi lại cùng nội dung: mất trả lời thì không báo nhầm là trùng mã. */
  save: ({ ma, ...body }: PaperBody, id: string | undefined, key: string): Promise<PaperType> =>
    id ? call('kiot.voucher-giay.update', { id, ...body }, { key, timeoutMs: 20_000 }) : call('kiot.voucher-giay.create', { ma, ...body }, { key, timeoutMs: 20_000 }),
});
export type PaperAdminApi = ReturnType<typeof paperAdminApi>;

export const paperForm = (row: PaperType | null): PaperBody => row
  ? { ma: row.ma, ten: row.ten, menh_gia: String(row.menh_gia), hinh_thuc_kt: row.hinh_thuc_kt ?? '', chi_nhanh: row.chi_nhanh ?? '', dang_dung: row.dang_dung }
  : { ma: '', ten: '', menh_gia: '', hinh_thuc_kt: '', chi_nhanh: '', dang_dung: true };

/** Ô đầu tiên phải sửa, hoặc nội dung để gửi. Mệnh giá là số đồng nguyên, từ 1 trở lên. */
export function paperBody(x: PaperBody, f: Fmt = {}): { bad: 'code' | 'name' | 'value' | 'method' | 'branch' } | { body: PaperBody } {
  const ma = x.ma.trim().toUpperCase(), ten = x.ten.trim(), hinh_thuc_kt = x.hinh_thuc_kt.trim(), chi_nhanh = x.chi_nhanh.trim().toUpperCase(), menh_gia = x.menh_gia.trim() ? readMoney(x.menh_gia, f) : null;
  if (!/^[A-Z0-9_-]{1,20}$/.test(ma)) return { bad: 'code' };
  if (!ten) return { bad: 'name' };
  if (menh_gia === null || sign(menh_gia) <= 0 || /\.\d*[1-9]/.test(menh_gia)) return { bad: 'value' };
  if (!/^[A-Za-z0-9_-]{0,32}$/.test(hinh_thuc_kt)) return { bad: 'method' };
  if (!/^[A-Z0-9_.-]{0,20}$/.test(chi_nhanh)) return { bad: 'branch' };
  return { body: { ma, ten, menh_gia: menh_gia.replace(/\.0*$/, ''), hinh_thuc_kt, chi_nhanh, dang_dung: x.dang_dung } };
}
