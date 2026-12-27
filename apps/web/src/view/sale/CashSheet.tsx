// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW "Thanh toán tiền mặt". ADAPT open-pos@104b3075:react/src/features/checkout/CashDialog.tsx (để trống = đưa đúng số, mệnh giá gợi ý, Enter xác nhận, sang Đa hình thức) trên Sheet của lõi.
//   Tiền thối ở đây là xem trước; số chính thức nằm ở biên nhận máy chủ.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { abs, minus, quickCash, readMoney, showMoney, sign, type Fmt } from '../../model/sale/money';
import { cashParts } from '../../model/sale/split';

export function CashSheet({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const [text, setText] = useState('');
  const total = s.quote.status === 'ok' ? s.quote.quote.totals.total : null;
  const given = text.trim() === '' ? total : readMoney(text, f);
  const change = total !== null && given !== null ? minus(given, total) : null;
  const short = change !== null && sign(change) < 0;
  const ok = change !== null && !short && sign(total!) > 0;
  const submit = () => {
    if (!ok || total === null) return;
    s.closePay();
    s.checkout.pay(cashParts(total, given), total);
  };
  return (
    <Sheet open title={t('cash_title')} onClose={s.closePay} error={text.trim() && given === null ? t('bad_amount') : null}
      footer={<><Btn onClick={s.closePay}>{t('cancel')}</Btn><Btn onClick={() => s.payWith('SPLIT')}>{t('to_split')}</Btn><Btn type="submit" form="ks-cash" tone="primary" disabled={!ok}>{t('confirm')}</Btn></>}>
      <form id="ks-cash" className="ks-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <small>{t('tendered_hint')}</small>
        <p className="ks-due"><span>{t('due')}</span><b>{total === null ? t('quoting') : showMoney(total, f)}</b></p>
        <label>{t('tendered')}
          <input inputMode="numeric" autoComplete="off" value={text} placeholder={showMoney(total, f)} onChange={(e) => setText(e.target.value)}
            onBlur={() => { const v = readMoney(text, f); if (v !== null) setText(showMoney(v, f)); }} />
        </label>
        <div className="ks-chips">{total === null ? null : quickCash(total).map((v) => <Chip key={v} type="button" on={given === v} onClick={() => setText(showMoney(v, f))}>{showMoney(v, f)}</Chip>)}</div>
        <p className="ks-change" data-short={short || undefined}><span>{t(short ? 'short' : 'change')}</span><b data-testid="change">{change === null ? '…' : showMoney(abs(change), f)}</b></p>
      </form>
    </Sheet>
  );
}
