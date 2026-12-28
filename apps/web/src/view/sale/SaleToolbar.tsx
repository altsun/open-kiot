// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW hàng ô đầu màn: tìm sản phẩm, số phiếu, ngày, ca, hình thức TT. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleToolbar.tsx.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import type { Fmt } from '../../model/sale/money';
import { chosenPay, payKeyOf, payLocked, payMethods, type PayChoice } from '../../model/sale/split';
import { SearchBox } from './SearchBox';

export function SaleToolbar({ s, onBrowse, t, f }: { s: Sale; onBrowse: () => void; t: ShellT; f: Fmt }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(i); }, []);
  const qr = s.qrReady, swap = Boolean(s.tab.exchange), picked = s.tab.payMethod;
  const label = (c: PayChoice) => { const k = payKeyOf(c, qr, swap); return payLocked(c, qr) ? `${t(`method.${c}`)} ${t('qr_not_set')}` : k ? `${t(`method.${c}`)} (${k})` : t(`method.${c}`); };
  // hoá đơn đã gửi: ô chỉ đọc, giữ đúng hình thức đã gửi dù cấu hình QR vừa đổi
  const value = s.tab.attempt ? picked : chosenPay(picked, qr, swap), choices: PayChoice[] = [...payMethods(qr, swap), 'SPLIT'];
  const missing = s.payMissing > 0;
  return (
    <div className="ks-toolbar">
      <SearchBox search={s.search} notAdded={s.notAdded} inputRef={s.searchRef} t={t} f={f} />
      <label className="ks-field"><span>{t('sale_no')}</span><input readOnly tabIndex={-1} value={t('sale_no_later')} /></label>
      <label className="ks-field"><span>{t('sale_date')}</span><input readOnly tabIndex={-1} value={dateTime(now, f)} /></label>
      <label className="ks-field"><span>{t('shift')}</span>
        <input readOnly className="ks-click" data-testid="shift" onClick={s.openShift} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.openShift(); } }} data-attention={s.shift === null || undefined} title={s.shift ? `${t('shift_since', { time: dateTime(s.shift.opened_at, f) })}. ${t('shift_click')}` : t('shift_click')}
          value={s.shift === undefined ? '…' : s.shift === null ? t('shift_none') : t(now.getHours() < 12 ? 'shift_am' : 'shift_pm')} />
      </label>
      <label className="ks-field"><span>{t('pay_method')}</span>
        <select key={s.payMissing} autoFocus={missing} data-missing={missing || undefined} aria-invalid={missing || undefined} value={value ?? ''} title={s.qrOff ?? undefined}
          disabled={Boolean(s.tab.attempt)} onChange={(e) => s.choose(e.target.value as PayChoice)}>
          <option value="" disabled>{t('pay_method_pick')}</option>
          {(value && !choices.includes(value) ? [value, ...choices] : choices).map((c) => <option key={c} value={c} disabled={payLocked(c, qr)}>{label(c)}</option>)}
        </select>
        {missing ? <em role="alert">{t('pay_method_required')}</em> : null}
      </label>
      {s.sources.length > 0 ? (
        <label className="ks-field"><span>{t('source')}</span>
          <select value={s.source} disabled={Boolean(s.tab.attempt || s.tab.online)} onChange={(e) => s.chooseSource(e.target.value)}>{s.sources.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select>
        </label>
      ) : null}
      <Btn className="ks-browse-open" onClick={onBrowse}>{t('bw_open')}</Btn>
    </div>
  );
}
