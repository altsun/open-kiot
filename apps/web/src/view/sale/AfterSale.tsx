// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:58 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — VIEW sau thanh toán: hộp hoá đơn điện tử rồi tới màn kết quả. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleDialogs.tsx.
import { useRef } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../../model/http';
import { useBill } from '../../controller/print/useBill';
import { useAfterSale } from '../../controller/sale/useAfterSale';
import type { Sale } from '../../controller/sale/useSale';
import { stateKey } from '../../model/einvoice/api';
import type { Receipt } from '../../model/sale/api';
import type { Fmt } from '../../model/sale/money';
import { EinvoiceSheet } from '../einvoice/EinvoiceSheet';
import { ReceiptSheet } from './ReceiptSheet';

/** Phím Enter vừa xác nhận tiền không được gửi luôn hoá đơn. */
const HOLD_ENTER_MS = 500;

export function AfterSale({ call, s, receipt, sends, t, f }: { call: KeyedCall; s: Sale; receipt: Receipt; sends: number; t: ShellT; f: Fmt }) {
  const { bill, print } = useBill(s.orders, receipt, s.who, s.counterName);
  const a = useAfterSale(call, receipt.sale_id, print), born = useRef(Date.now());
  if (a.waiting) return null;
  if (a.sheet) {
    return (
      <div onKeyDownCapture={(e) => { if (e.key === 'Enter' && a.sheet === 'pay' && (e.repeat || Date.now() - born.current < HOLD_ENTER_MS)) { e.preventDefault(); e.stopPropagation(); } }}>
        <EinvoiceSheet api={a.api} saleId={receipt.sale_id} onChanged={a.sent} onClose={a.close} t={t} f={f} />
      </div>
    );
  }
  const vat = a.x && a.x.issuer !== 'none' ? { state: `${t(stateKey(a.x))}${a.x.invoice_no ? ` · ${a.x.invoice_no}` : ''}`, open: a.vat ? a.open : undefined } : undefined;
  return <ReceiptSheet receipt={receipt} sends={sends} bill={bill} print={print} vat={vat} onNext={s.checkout.nextReceipt} t={t} f={f} />;
}
