// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:41 PM Johnny Chu - Chu Hoàng Anh] L1-KM-KHACH — CONTROLLER: chương trình đang áp còn thiếu thông tin khách nào và mở đúng chỗ để bổ sung. PORT open-pos@104b3075:react/src/features/promotions/khachBatBuoc.ts, sale/SaleScreen.tsx:225. Thiếu gì do máy chủ trả ở báo giá.
import { useEffect } from 'react';
import { isLocked, type CartTab } from '../../model/sale/cart';
import { needFix } from '../../model/sale/promo';
import type { CustomerBox } from './useCustomer';
import type { CustomerCare } from './useCustomerCare';
import type { QuoteState } from './useQuote';

export function useNeed(quote: QuoteState, tab: CartTab, care: CustomerCare, box: CustomerBox, stop: boolean, closePay: () => void) {
  const got = quote.status === 'ok' ? quote.quote.promo : quote.status === 'loading' ? quote.last?.promo : null;
  const list = got?.need_customer ?? [], fields = [...new Set(list.flatMap((x) => x.fields))], c = tab.customer;
  const how = needFix(fields, { chosen: Boolean(c), locked: isLocked(tab) || Boolean(tab.exchange), canEdit: care.canEdit, isNew: care.isNew });
  const toBox = () => box.ref.current?.focus();
  // chưa mở hộp trả tiền nào; đưa con trỏ về ô khách như OpenPOS
  useEffect(() => { if (stop) { closePay(); toBox(); } }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ theo lúc bấm Thanh toán
  return {
    items: list.map((x) => ({ id: x.program_id, name: got?.applied.find((a) => a.program_id === x.program_id)?.name ?? x.code, fields: x.fields })), how,
    fix: () => { if (how === 'edit') void care.openEdit(fields); else if (how === 'add' && c) care.openAdd(c.phone, { name: c.name, need: fields }); else { if (how === 'other') box.clear(); setTimeout(toBox, 0); } },
  };
}
