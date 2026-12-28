// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — luật vòng đời đơn online (thuần): Mới → Đã xác nhận → Đang giao → Hoàn tất | Đã huỷ. Theo open-ketoan modules/pos/api/online-orders.ts và open-pos react/src/features/online/online.ts.
export type OnlineStatus = 'new' | 'confirmed' | 'shipping' | 'done' | 'cancelled';
export type OnlineCancelKind = 'customer' | 'bom' | 'shop';
export type OnlineSide = 'bot' | 'shop';
export const ONLINE_STATUS_LABEL: Record<OnlineStatus, string> = { new: 'Mới', confirmed: 'Đã xác nhận', shipping: 'Đang giao', done: 'Hoàn tất', cancelled: 'Đã huỷ' };
export const ONLINE_CANCEL_LABEL: Record<OnlineCancelKind, string> = { customer: 'Khách huỷ', bom: 'Khách bom hàng', shop: 'Shop huỷ' };
/** Nguồn của đơn nhân viên lập tay. */
export const ONLINE_MANUAL = 'tay';
/** Việc phía khách mà cửa hàng cần xem lại; lúc lập đơn không tính. */
export const ONLINE_FEEDBACK = ['updated', 'lines_changed', 'cancelled', 'request', 'complaint', 'note', 'messages', 'payment_notice'] as const;

export const onlineOpen = (s: OnlineStatus): boolean => s === 'new' || s === 'confirmed' || s === 'shipping';
/** Còn sửa, hẹn lại, chuyển cửa hàng được: hàng chưa rời cửa hàng. */
export const onlineEditable = (s: OnlineStatus): boolean => s === 'new' || s === 'confirmed';
export const onlineMayGo = (from: OnlineStatus, to: 'confirmed' | 'shipping'): boolean => from === 'new' || (to === 'shipping' && from === 'confirmed');
/** Loại huỷ chọn được: hàng chưa đi thì khách huỷ không tính bom; đang giao mà không nhận là khách bom. */
export function onlineCancelKinds(s: OnlineStatus): readonly OnlineCancelKind[] {
  return s === 'new' ? ['customer', 'shop'] : s === 'confirmed' ? ['customer', 'bom', 'shop'] : s === 'shipping' ? ['bom', 'shop'] : [];
}
/** Khách xin huỷ lúc đang giao mà cửa hàng nhận: khách bom. */
export const onlineAcceptedCancel = (s: OnlineStatus): OnlineCancelKind => (s === 'shipping' ? 'bom' : 'customer');

export type OnlineBotAction = 'update' | 'cancel' | 'payment' | 'complaint' | 'messages' | 'note';
/** Việc bot được làm lúc này; đang giao thì sửa, huỷ thành yêu cầu chờ cửa hàng duyệt. */
export function onlineBotActions(s: OnlineStatus): readonly OnlineBotAction[] {
  if (onlineEditable(s)) return ['update', 'cancel', 'payment', 'messages', 'note'];
  if (s === 'shipping') return ['update', 'cancel', 'payment', 'complaint', 'messages', 'note'];
  return s === 'done' ? ['complaint', 'messages', 'note'] : ['messages', 'note'];
}

/** Mã đơn trong ngày: OL + yyMMdd + số thứ tự, ít nhất 4 chữ số. */
export const onlineCode = (day: string, seq: number): string => `OL${day.slice(2).replace(/-/g, '')}${String(seq).padStart(4, '0')}`;

const ALIAS: Record<string, readonly string[]> = { FB: ['FACEBOOK'], ZL: ['ZALO'], IG: ['IG', 'INSTAGRAM'], TT: ['TIKTOK', 'TIK TOK'], TIKTOK: ['TIKTOK', 'TIK TOK'], WEB: ['WEBSITE'] };
const fold = (s: string) => s.normalize('NFC').trim().toUpperCase();
/** Kênh bán của hoá đơn ra từ đơn online: trùng mã, trùng tên, kênh online có tên gần đúng, kênh online đầu tiên. Đơn lập tay hoặc không có kênh online: để mặc định. */
export function onlineSaleSource(source: string, list: readonly { code: string; name: string; kind: string }[]): string | undefined {
  const src = fold(source);
  if (src === '' || src === fold(ONLINE_MANUAL)) return undefined;
  const exact = list.find((s) => fold(s.code) === src) ?? list.find((s) => fold(s.name) === src);
  if (exact) return exact.code;
  const online = list.filter((s) => s.kind === 'online'), words = ALIAS[src] ?? [src];
  return (online.find((s) => words.some((w) => fold(s.code).replace(/_/g, ' ').includes(w) || fold(s.name).includes(w))) ?? online[0])?.code;
}

export type OnlineStepAction = 'confirm' | 'ship' | 'complete';
export interface OnlineStep { /** 0 Mới · 1 Đã xác nhận · 2 Đang giao · 3 Hoàn tất · -1 đã huỷ */ index: number; primary: OnlineStepAction | null; alt: OnlineStepAction | null }
/** Mỗi trạng thái một nút chính; khách đến lấy (không có địa chỉ) thì khỏi qua Đang giao. */
export function onlineStep(o: { status: OnlineStatus; address: string }): OnlineStep {
  if (o.status === 'new') return { index: 0, primary: 'confirm', alt: null };
  if (o.status === 'confirmed') return o.address.trim() === '' ? { index: 1, primary: 'complete', alt: null } : { index: 1, primary: 'ship', alt: 'complete' };
  if (o.status === 'shipping') return { index: 2, primary: 'complete', alt: null };
  return { index: o.status === 'done' ? 3 : -1, primary: null, alt: null };
}
