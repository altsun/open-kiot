// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW "Thanh toán tiền mặt". ADAPT open-pos@104b3075:react/src/features/checkout/CashDialog.tsx (để trống = đưa đúng số, mệnh giá gợi ý, Enter xác nhận, sang Đa hình thức) trên Sheet của lõi.
//   Tiền thối ở đây là xem trước; số chính thức nằm ở biên nhận máy chủ.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { abs, minus, quickCash, readMoney, showMoney, sign, type Fmt } from '../../model/sale/money';
import { canOwe, fullPhone, type CartCustomer } from '../../model/sale/customer';
import { shipShort } from '../../model/sale/ship';
import { cashParts, owedCashParts } from '../../model/sale/split';

export function CashSheet({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const [text, setText] = useState('');
  const total = s.due;
  const given = text.trim() === '' ? total : readMoney(text, f);
  const change = total !== null && given !== null ? minus(given, total) : null;
  const short = change !== null && sign(change) < 0;
  // Ghi nợ phần còn thiếu: khách đang gắn đủ tên + SĐT thì dùng luôn, không thì nhập ngay ở đây (retail.sell-on-credit)
  const [owing, setOwing] = useState(false);
  const [typed, setTyped] = useState({ name: '', phone: '' });
  const known = canOwe(s.tab.customer) ? s.tab.customer : undefined;
  const debtor: CartCustomer = known ?? { ...(s.tab.customer?.code ? { code: s.tab.customer.code } : {}), ...typed };
  // đơn đổi hàng luôn mang khách của đơn gốc: khách đó thiếu tên hoặc SĐT thì không ghi nợ được
  const mayOwe = s.sellOnCredit && (!s.exchange || Boolean(known));
  const owe = owing && short && mayOwe;
  // Ship là tiền giữ hộ, không ghi nợ được: khách phải đưa ít nhất bằng tiền ship
  const shipLeft = owe && given !== null ? shipShort([{ method: 'TM', amount: given }], s.ship) : '0';
  const ok = sign(shipLeft) === 0 && change !== null && (sign(total!) > 0 || s.covered) && (!short || (owe && canOwe(debtor)));
  const submit = () => {
    if (!ok || total === null) return;
    s.closePay();
    if (owe && given !== null) s.checkout.pay(owedCashParts(given), total, { amount: abs(change!), customer: debtor });
    else s.checkout.pay(cashParts(total, given), total);
  };
  return (
    <Sheet open title={t('cash_title')} onClose={s.closePay} error={text.trim() && given === null ? t('bad_amount') : sign(shipLeft) > 0 ? t('ship_short', { amount: showMoney(shipLeft, f) }) : null}
      footer={<><Btn onClick={s.closePay}>{t('cancel')}</Btn><Btn onClick={() => s.payWith('SPLIT')}>{t('to_split')}</Btn><Btn type="submit" form="ks-cash" tone="primary" disabled={!ok}>{t(owe ? 'owe_confirm' : 'confirm')}</Btn></>}>
      <form id="ks-cash" className="ks-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <small>{t('tendered_hint')}</small>
        <p className="ks-due"><span>{t('due')}</span><b>{total === null ? t('quoting') : showMoney(total, f)}</b></p>
        <label>{t('tendered')}
          <input inputMode="numeric" autoComplete="off" value={text} placeholder={showMoney(total, f)} onChange={(e) => setText(e.target.value)}
            onBlur={() => { const v = readMoney(text, f); if (v !== null) setText(showMoney(v, f)); }} />
        </label>
        <div className="ks-chips">{total === null ? null : quickCash(total).map((v) => <Chip key={v} type="button" on={given === v} onClick={() => setText(showMoney(v, f))}>{showMoney(v, f)}</Chip>)}</div>
        <p className="ks-change" data-short={short || undefined}><span>{t(short ? 'short' : 'change')}</span><b data-testid="change">{change === null ? '…' : showMoney(abs(change), f)}</b></p>
        {short && mayOwe && !owing ? <Btn onClick={() => { setOwing(true); setTyped({ name: s.tab.customer?.name ?? '', phone: s.tab.customer?.phone ?? '' }); }}>{t('owe_rest', { amount: showMoney(abs(change!), f) })}</Btn> : null}
        {owe ? (
          <fieldset className="ks-owe">
            <legend>{t('owe_title', { amount: showMoney(abs(change!), f) })}</legend>
            {known ? <p>{t('owe_who')}: <b>{known.name}</b> · {known.phone}</p> : (
              <>
                <label>{t('owe_name')}<input autoFocus value={typed.name} maxLength={200} onChange={(e) => setTyped((x) => ({ ...x, name: e.target.value }))} /></label>
                <label>{t('owe_phone')}<input inputMode="tel" value={typed.phone} onChange={(e) => setTyped((x) => ({ ...x, phone: e.target.value }))} /></label>
                {typed.phone.trim() && !fullPhone(typed.phone) ? <p role="alert" className="ks-warn">{t('err.BAD_PHONE')}</p> : null}
              </>
            )}
            <small>{t('owe_note', { amount: showMoney(given, f) })}</small>
          </fieldset>
        ) : null}
      </form>
    </Sheet>
  );
}
