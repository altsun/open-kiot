// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:35 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-STT — MODEL thuần: hộp hoá đơn ngay sau thu tiền ra bằng lối nào. Theo open-pos@104b3075:react/src/features/einvoice/EinvoiceDialog.tsx (techFail, closeOnTechFail).
import { errorCode } from '../sale/attempt';

/** Quá ngần này mà máy chủ chưa trả lời thì coi là hết giờ chờ: thu ngân có lối ra, việc gửi (nếu đã tới máy chủ) vẫn chạy. */
export const PATIENCE_MS = 5_000;
/** wait: chờ trong hộp. send: gửi thuế và in bill. print: không còn gì để hỏi, in bill và đóng. fail: lỗi kỹ thuật, in bill, đóng, nhắc gửi lại. */
export type BoxExit = 'wait' | 'send' | 'print' | 'fail';
export interface BoxState { /** null = chưa đọc được hoá đơn. */ x: { can_issue: boolean } | null; error: unknown; busy: boolean; /** Đã chờ quá PATIENCE_MS. */ slow: boolean }

/** Lần gửi trước đã tới máy chủ, chỉ mất câu trả lời. */
const RECEIVED = ['EINVOICE_BUSY', 'EINVOICE_ISSUED'];
/** Người mua sai, hoặc phải xem lại đơn có hàng dưới 24 tháng, thì ở lại sửa; mọi lỗi khác, kể cả mã lạ, là lỗi kỹ thuật để không ai kẹt trong hộp. */
export const isBuyerProblem = (e: unknown): boolean => ['BUYER_INVALID', 'UNDER24_CONFIRM'].includes(errorCode(e));

export function boxExits({ x, error, busy, slow }: BoxState): BoxExit[] {
  if (busy) return slow ? ['fail'] : ['wait'];
  if (error && RECEIVED.includes(errorCode(error))) return ['print'];
  if (!x) return error ? ['fail'] : ['wait'];
  if (error && !isBuyerProblem(error)) return ['send', 'fail'];
  return x.can_issue ? ['send'] : ['print'];
}
