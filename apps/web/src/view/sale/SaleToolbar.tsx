// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW hàng ô đầu màn: tìm sản phẩm, số phiếu, ngày, ca, hình thức TT. ADAPT open-pos@104b3075:react/src/features/sale/parts/SaleToolbar.tsx.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import type { Sale } from '../../controller/sale/useSale';
import type { Fmt } from '../../model/sale/money';
import { PAY_CHOICES, PAY_KEY, type PayChoice } from '../../model/sale/split';
import { SearchBox } from './SearchBox';

export function SaleToolbar({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(i); }, []);
  const label = (c: PayChoice) => (PAY_KEY[c] ? `${t(`method.${c}`)} (${PAY_KEY[c]})` : t(`method.${c}`));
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
        <select key={s.payMissing} autoFocus={missing} data-missing={missing || undefined} aria-invalid={missing || undefined} value={s.tab.payMethod ?? ''}
          disabled={Boolean(s.tab.attempt)} onChange={(e) => s.choose(e.target.value as PayChoice)}>
          <option value="" disabled>{t('pay_method_pick')}</option>
          {PAY_CHOICES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
        </select>
        {missing ? <em role="alert">{t('pay_method_required')}</em> : null}
      </label>
      {s.sources.length > 0 ? (
        <label className="ks-field"><span>{t('source')}</span>
          <select value={s.source} disabled={Boolean(s.tab.attempt)} onChange={(e) => s.chooseSource(e.target.value)}>{s.sources.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select>
        </label>
      ) : null}
    </div>
  );
}
