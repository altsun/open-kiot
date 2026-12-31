// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW kết quả bán (số phiếu, tổng, khách đưa, tiền thối), toàn số từ biên nhận máy chủ. ADAPT open-pos@104b3075:react/src/features/checkout/ResultDialog.tsx. Enter = bán đơn mới.
import { useEffect, useRef } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { BillModel } from '../../model/print/bill';
import type { Receipt } from '../../model/sale/api';
import { showMoney, sign, sum, type Fmt } from '../../model/sale/money';
import { paidName, voucherDay, voucherValue, withoutBrand } from '../../model/sale/vouchers';
import { BillPreview } from '../print/BillPreview';

export interface ReceiptProps { receipt: Receipt; sends: number; bill: BillModel[] | null; print: () => void; /** Trạng thái hoá đơn điện tử; không có `open` thì không có nút. */ vat?: { state: string; open?: () => void }; /** Việc còn phải làm với đơn này. */ warn?: string; onNext: () => void; t: ShellT; f: Fmt }

export function ReceiptSheet({ receipt: r, sends, bill, print, vat, warn, onNext, t, f }: ReceiptProps) {
  // Phím P = in bill, chỉ khi hộp kết quả đang mở
  const onP = useRef(print);
  onP.current = print;
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { e.preventDefault(); onP.current(); } };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const tendered = r.payments.find((p) => p.method === 'TM')?.tendered;
  const shipCash = r.ship?.payments.find((p) => p.method === 'TM')?.amount ?? '0'; // máy chủ đã tách phần ship ra khỏi khoản thu
  const used = r.vouchers?.used ?? [], paid = withoutBrand(r.payments, used);
  const row = (label: string, value: string, testid?: string, big = false) => <p key={label} data-big={big || undefined}><span>{label}</span><b data-testid={testid}>{value}</b></p>;
  return (
    <Sheet open title={t('done', { no: r.sale_no })} onClose={onNext} footer={<><Btn onClick={print}>{t('print')}</Btn>{vat?.open ? <Btn onClick={vat.open}>{t('ot_vat')}</Btn> : null}<Btn tone="primary" autoFocus onClick={onNext}>{t('next')}</Btn></>}>
      <div className="ks-form ks-result" data-testid="receipt" data-sale-id={r.sale_id}>
        <small>{t(r.offline ? 'off_saved' : 'done_saved')}</small>
        {row(t('customer'), r.partner_name || t('walk_in'))}
        {row(t('line_count'), String(r.lines.length))}
        {row(t('goods_and_tax'), `${showMoney(r.totals.before_tax, f)} / ${showMoney(r.totals.tax, f)}`)}
        {row(t('sum'), showMoney(r.totals.total, f), 'receipt-total', true)}
        {r.exchange_return ? row(t('exchange_done', { no: r.exchange_return.return_no }), `−${showMoney(r.exchange_return.total, f)}`, 'receipt-exchange') : null}
        {used.map((u) => row(t('vc_paid', { code: u.code, name: u.name }), `${u.issuer === 'brand' ? '' : '−'}${showMoney(u.amount, f)}`, 'receipt-voucher'))}
        {paid.length > 1 || (paid[0] && (paid[0].method !== 'TM' || paid.length < r.payments.length)) ? paid.map((p) => row(paidName(p, t), showMoney(p.amount, f))) : null}
        {r.ship ? row(t('ship_outside'), showMoney(r.ship.amount, f), 'receipt-ship') : null}
        {tendered ? row(t('tendered'), showMoney(sum([tendered, shipCash]), f), 'receipt-tendered') : null}
        {sign(r.debt) > 0 ? row(t('o_debt'), showMoney(r.debt, f), 'receipt-debt', true) : null}
        {tendered && sign(r.debt) === 0 ? row(t('change'), showMoney(r.change, f), 'receipt-change', true) : null}
        {r.z_code ? row(t('bz_title'), t('bz_lines', { code: r.z_code, n: r.lines.filter((l) => l.bill_z).length })) : null}
        {r.vouchers?.issued.map((v) => row(t('vc_next', { name: v.name }), `${v.code} · ${voucherValue(v, t, f)}${v.expires_on ? ` · ${t('vc_until', { date: voucherDay(v.expires_on) })}` : ''}`, 'receipt-issued'))}
        {vat ? row(t('ot_send'), vat.state, 'receipt-einvoice') : null}
        {warn ? <p role="alert" className="ks-problem">{warn}</p> : null}
        {r.gift_tax_warnings?.length ? <p role="alert" className="ks-problem">{t('bz_gift_tax', { items: r.gift_tax_warnings.map((g) => `${g.sku} (${g.name})`).join(', ') })}</p> : null}
        {bill ? bill.map((b) => <BillPreview key={b.title} bill={b} />) : <small role="status">{t('bill_wait')}</small>}
        {sends > 1 ? <small>{t('done_resent', { n: sends })}</small> : null}
      </div>
    </Sheet>
  );
}
