// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:43 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — CONTROLLER sau thanh toán: cửa hàng bật hoá đơn thì phải qua hộp hoá đơn rồi mới tới màn kết quả; ra khỏi hộp bằng lối nào cũng in bill đúng một lần; phát hành chạy ngầm, người mua sai thì mở lại hộp. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleDialogs.tsx (CheckoutDialogs).
import { useEffect, useRef, useState } from 'react';
import type { EinvoiceApi, Issuer } from '../../model/einvoice/api';
import { asksAfterPay, hasVatButton, reopens } from '../../model/einvoice/after-pay';
import { useEinvoice } from '../einvoice/useEinvoices';

/** Nơi phát hành hoá đơn, đọc khi mở màn bán để biết trước lúc thu tiền; chưa đọc được (null) thì hỏi lại ở hoá đơn kế, không hỏi sau thanh toán. */
export function useIssuer(api: EinvoiceApi, tabId: string): Issuer | null {
  const [issuer, setIssuer] = useState<Issuer | null>(null);
  useEffect(() => {
    if (issuer !== null) return;
    let off = false;
    api.issuer().then((x) => { if (!off) setIssuer(x); }, () => undefined); // nuot-loi: không biết thì vẫn bán và in bill như cửa hàng chưa bật
    return () => { off = true; };
  }, [api, issuer, tabId]);
  return issuer;
}

/** `ask`: hộp ngay sau thu tiền đang mở. `failed`: đã ra bằng lối lỗi kỹ thuật, nhắc gửi lại. */
export function useAskEinvoice(issuer: Issuer | null, print: () => void) {
  const [step, setStep] = useState<'ask' | 'done' | 'failed'>(() => (asksAfterPay(issuer) ? 'ask' : 'done'));
  const [on] = useState(() => asksAfterPay(issuer)), out = useRef(false);
  const leave = (to: 'done' | 'failed') => { if (out.current) return; out.current = true; print(); setStep(to); };
  return { step, on, sent: () => leave('done'), techFail: () => leave('failed') };
}

/** Trạng thái hoá đơn ở màn kết quả. */
export function useSaleEinvoice(api: EinvoiceApi, saleId: string) {
  const { x, reload } = useEinvoice(api, saleId, () => undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (x && reopens(x)) setOpen(true); }, [x]);
  return { x, button: x !== null && hasVatButton(x), open, show: () => setOpen(true), close: () => setOpen(false), sent: () => { setOpen(false); void reload(); } };
}
