// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — đơn online thành hoá đơn điền sẵn cho màn bán (hàng, khách, kênh, phí ship, ghi chú). Chốt hoá đơn gửi `online_id` thì máy chủ hoàn tất đơn online cùng lúc. Theo open-pos react/src/features/online/online.ts (onlineFill).
import { onlineSaleSource } from '@open-kiot/retail-kernel';
import type { OnlineOrder } from './api';
import { missingSkus } from './form';

export interface OnlineFill { online_id: string; lines: { item_id: string; unit: string; qty: string }[]; customer: { name: string; phone: string }; source?: string; /** Khách trả tiền ship; "0" = không có. */ ship: string; note: string; /** Mã không có trong danh mục, chưa đưa vào hoá đơn. */ missing: string[]; /** Khách đã báo chuyển khoản: nhắc thu ngân đối chiếu. */ notice: { amount: string; reference: string } | null }
/** `null` = không mặt hàng nào bán được. */
export function onlineFill(o: OnlineOrder, sources: readonly { code: string; name: string; kind: string }[]): OnlineFill | null {
  const lines = o.lines.flatMap((l) => (l.item_id ? [{ item_id: l.item_id, unit: l.unit, qty: l.qty }] : []));
  if (!lines.length) return null;
  const source = onlineSaleSource(o.source, sources), p = o.payment_notice, address = o.address.trim(), note = o.note.trim();
  return { online_id: o.id, lines, customer: { name: o.customer_name.trim() || 'Khách online', phone: o.phone }, ...(source ? { source } : {}), ship: o.ship_fee, missing: missingSkus(o), notice: p ? { amount: p.amount, reference: p.reference } : null,
    note: [`Đơn online ${o.code}`, address && `Giao: ${address}`, note].filter(Boolean).join(' · ') };
}
