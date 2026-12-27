// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:37 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON — hai trường lô của một dòng phiếu (đề nghị điều chuyển, chuyển kho): hình nhận vào, trả ra. Chưa chọn lô thì không có mặt.
import { z } from 'zod';

const NGAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Hạn dùng dạng YYYY-MM-DD').refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Ngày không có thật');
/** Trường nhận vào của một dòng. */
export const loXin = { lot_no: z.string().trim().max(64).default('').describe('Trống = tự động: lô hạn gần trước lúc xuất'),
  exp_date: NGAY.nullable().optional().describe('Phân biệt các lô cùng số; null = lô không hạn; không gửi = lô cùng số có hạn gần nhất') };
/** Trường trả ra: chỉ có khi đã chọn lô. */
export const loRa = { lot_no: z.string().optional(), exp_date: z.string().nullable().optional() };
export interface LoDong { lot_no?: string; exp_date?: string | null }
export const loCua = (l: LoDong): LoDong => (l.lot_no ? { lot_no: l.lot_no, exp_date: l.exp_date ?? null } : {});
/** Dòng đọc từ CSDL: bỏ hai trường khi chưa chọn lô. */
export const boLoTrong = <L extends LoDong>(l: L): L => { const { lot_no: _n, exp_date: _e, ...con } = l; return { ...con, ...loCua(l) } as L; };
