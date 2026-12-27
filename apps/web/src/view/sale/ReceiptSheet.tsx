// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW kết quả bán (số phiếu, tổng, khách đưa, tiền thối), toàn số từ biên nhận máy chủ. ADAPT open-pos@104b3075:react/src/features/checkout/ResultDialog.tsx. Enter = bán đơn mới.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Receipt } from '../../model/sale/api';
import { showMoney, type Fmt } from '../../model/sale/money';

export interface ReceiptProps { receipt: Receipt | null; sends: number; onNext: () => void; t: ShellT; f: Fmt }

export function ReceiptSheet({ receipt: r, sends, onNext, t, f }: ReceiptProps) {
  if (!r) return null;
  const tendered = r.payments.find((p) => p.method === 'TM')?.tendered;
  const row = (label: string, value: string, testid?: string, big = false) => <p key={label} data-big={big || undefined}><span>{label}</span><b data-testid={testid}>{value}</b></p>;
  return (
    <Sheet open title={t('done', { no: r.sale_no })} onClose={onNext} footer={<Btn tone="primary" autoFocus onClick={onNext}>{t('next')}</Btn>}>
      <div className="ks-form ks-result" data-testid="receipt" data-sale-id={r.sale_id}>
        <small>{t('done_saved')}</small>
        {row(t('customer'), r.partner_name || t('walk_in'))}
        {row(t('line_count'), String(r.lines.length))}
        {row(t('goods_and_tax'), `${showMoney(r.totals.before_tax, f)} / ${showMoney(r.totals.tax, f)}`)}
        {row(t('sum'), showMoney(r.totals.total, f), 'receipt-total', true)}
        {r.payments.length > 1 || r.payments[0]?.method !== 'TM' ? r.payments.map((p) => row(t(`method.${p.method}`), showMoney(p.amount, f))) : null}
        {tendered ? row(t('tendered'), showMoney(tendered, f)) : null}
        {tendered ? row(t('change'), showMoney(r.change, f), 'receipt-change', true) : null}
        {sends > 1 ? <small>{t('done_resent', { n: sends })}</small> : null}
      </div>
    </Sheet>
  );
}
