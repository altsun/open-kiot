// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:43 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — VIEW sau thanh toán: hộp hoá đơn điện tử rồi tới màn kết quả. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleDialogs.tsx.
import { useRef } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useBill } from '../../controller/print/useBill';
import { useAskEinvoice, useSaleEinvoice } from '../../controller/sale/useAfterSale';
import type { Sale } from '../../controller/sale/useSale';
import { stateKey, type EinvoiceApi, type Issuer } from '../../model/einvoice/api';
import type { Receipt } from '../../model/sale/api';
import type { Fmt } from '../../model/sale/money';
import { EinvoiceSheet } from '../einvoice/EinvoiceSheet';
import { ReceiptSheet, type ReceiptProps } from './ReceiptSheet';

/** Phím Enter vừa xác nhận tiền không được gửi luôn hoá đơn. */
const HOLD_ENTER_MS = 500;

export function AfterSale({ api, issuer, s, receipt, sends, t, f }: { api: EinvoiceApi; issuer: Issuer | null; s: Sale; receipt: Receipt; sends: number; t: ShellT; f: Fmt }) {
  const { bill, print } = useBill(s.orders, receipt, s.who, s.counterName);
  const a = useAskEinvoice(receipt.offline ? null : issuer, print), born = useRef(Date.now());
  if (a.step === 'ask') {
    return (
      <div onKeyDownCapture={(e) => { if (e.key === 'Enter' && (e.repeat || Date.now() - born.current < HOLD_ENTER_MS)) { e.preventDefault(); e.stopPropagation(); } }}>
        <EinvoiceSheet api={api} saleId={receipt.sale_id} onChanged={a.sent} onClose={a.techFail} afterPay={{ onTechFail: a.techFail }} t={t} f={f} />
      </div>
    );
  }
  const props: ReceiptProps = { receipt, sends, bill, print, onNext: s.checkout.nextReceipt, t, f };
  return a.on ? <WithEinvoice api={api} props={{ ...props, warn: a.step === 'failed' ? t('ot_tech_fail', { no: receipt.sale_no }) : undefined }} /> : <ReceiptSheet {...props} />;
}

function WithEinvoice({ api, props }: { api: EinvoiceApi; props: ReceiptProps }) {
  const { receipt, t, f } = props, v = useSaleEinvoice(api, receipt.sale_id), { x } = v;
  if (v.open) return <EinvoiceSheet api={api} saleId={receipt.sale_id} onChanged={v.sent} onClose={v.close} t={t} f={f} />;
  return <ReceiptSheet {...props} warn={x && x.state !== 'none' ? undefined : props.warn /* máy chủ đã nhận thì xem trạng thái, thôi nhắc */} vat={x ? { state: `${t(stateKey(x))}${x.invoice_no ? ` · ${x.invoice_no}` : ''}`, open: v.button ? v.show : undefined } : undefined} />;
}
