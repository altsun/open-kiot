// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:58 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — CONTROLLER sau thanh toán: hỏi hoá đơn của đơn vừa bán, tự mở hộp hoá đơn trước màn kết quả, gửi xong thì in bill và để việc phát hành chạy ngầm. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleDialogs.tsx (CheckoutDialogs).
import { useEffect, useMemo, useState } from 'react';
import { einvoiceApi } from '../../model/einvoice/api';
import { hasVatButton, opensAfterPay, reopens } from '../../model/einvoice/after-pay';
import type { KeyedCall } from '../../model/http';
import { useEinvoice } from '../einvoice/useEinvoices';

/** Mạng chậm thì hiện kết quả trước: thu ngân cần thấy tiền thối. */
const WAIT_MS = 1_000;
const quiet = () => undefined;

export function useAfterSale(call: KeyedCall, saleId: string, print: () => void) {
  const api = useMemo(() => einvoiceApi(call), [call]);
  const { x, error, reload } = useEinvoice(api, saleId, quiet);
  const [sheet, setSheet] = useState<'pay' | 'hand' | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShown(true), WAIT_MS); return () => clearTimeout(id); }, []);
  useEffect(() => {
    if (!x) return;
    if (!shown && opensAfterPay(x)) setSheet('pay');
    else if (reopens(x)) setSheet('hand');
    setShown(true);
  }, [x]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ xét khi máy chủ trả bản mới
  return {
    api, x, sheet, waiting: !shown && !error, vat: x !== null && hasVatButton(x), open: () => setSheet('hand'), close: () => setSheet(null),
    /** Máy chủ đã nhận lệnh: in bill ngay (chỉ lần mở sau thanh toán), đóng hộp, theo dõi tiếp ở màn kết quả. */
    sent: () => { if (sheet === 'pay') print(); setSheet(null); void reload(); },
  };
}
