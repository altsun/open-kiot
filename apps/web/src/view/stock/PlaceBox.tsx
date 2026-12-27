// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — VIEW hai ô chọn có gõ tìm của form đề nghị: chi nhánh nhận, khách hàng (không bắt buộc). ADAPT open-pos@104b3075:react/src/features/khoChuyen/TransferRequestFormPage.tsx (BranchCombobox, CustomerPicker).
import { useState, type KeyboardEvent } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useFresh } from '../../controller/useFresh';
import { useSettled } from '../../controller/stock/useStock';
import { customersApi } from '../../model/customers/api';
import type { KeyedCall } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { findPlaces, placeLabel, resolvePlace, type Head } from '../../model/stock/request';
import type { Receive } from '../../model/stock/request-api';

type P = { head: Head; onChange: (h: Head) => void; t: ShellT };
export function PlaceBox({ head, places, onChange, t }: P & { places: readonly Receive[] }) {
  /** Chữ lọc; bấm vào ô thì hiện cả danh sách dù ô đang có chữ. null = đang đóng. */
  const [q, setQ] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const rows = q === null ? [] : findPlaces(places, q), show = (x: string) => { setQ(x); setAt(0); };
  const pick = (r: Receive) => { onChange({ ...head, to: r, text: placeLabel(r) }); setQ(null); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (q === null) show(''); else if (rows.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length); }
    if (e.key === 'Enter') { e.preventDefault(); if (rows[at]) pick(rows[at]); }
    if (e.key === 'Escape' && q !== null) { e.nativeEvent.stopImmediatePropagation(); setQ(null); } // chỉ đóng gợi ý, không đóng hộp
  };
  return (
    <div className="st-find">
      <label>{t('dn_to')}<input role="combobox" aria-expanded={q !== null} aria-controls="dn-places" autoComplete="off" placeholder={t(places.length ? 'dn_to_ph' : 'dn_to_none')} value={head.text}
        onChange={(e) => { onChange({ ...head, text: e.target.value, to: resolvePlace(places, e.target.value) }); show(e.target.value); }} onClick={() => { if (q === null) show(''); }} onKeyDown={keys} onBlur={() => setQ(null)} /></label>
      <small data-testid="dn-picked" data-bad={(head.text.trim() !== '' && !head.to) || undefined}>{head.to ? t('dn_to_picked', { place: placeLabel(head.to) }) : t(head.text.trim() ? 'dn_to_unknown' : 'dn_to_empty')}</small>
      {q === null ? null : (
        <ul id="dn-places" role="listbox" aria-label={t('dn_places')}>
          {rows.length === 0 ? <li>{t('dn_to_no_match')}</li> : null}
          {rows.map((r, i) => <li key={placeLabel(r)} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}><b>{placeLabel(r)}</b>{r.is_parent ? <small> {t('dn_parent')}</small> : null}</li>)}
        </ul>
      )}
    </div>
  );
}

export function CustomerBox({ head, call, onChange, t, f }: P & { call: KeyedCall; f: Fmt }) {
  const [text, setText] = useState(() => [head.partner_code, head.partner_name].filter(Boolean).join(' — '));
  const [typing, setTyping] = useState(false);
  const q = useSettled(typing ? text.trim() : '', 300);
  const r = useFresh(typing && q.length >= 2 ? `dn-kh:${q}` : null, () => customersApi(call).search(q));
  return (
    <div className="st-find">
      <label>{t('dn_customer')}<input autoComplete="off" placeholder={t('dn_customer_ph')} value={text} onChange={(e) => { setText(e.target.value); setTyping(true); onChange({ ...head, partner_code: '', partner_name: '' }); }} onBlur={() => setTyping(false)} /></label>
      <small>{head.partner_code ? t('dn_customer_picked', { who: [head.partner_code, head.partner_name].filter(Boolean).join(' — ') }) : t('dn_customer_none')}</small>
      {!typing || q.length < 2 ? null : (
        <ul role="listbox" aria-label={t('dn_customers')}>
          {r.error ? <li>{cashierError(r.error, [], t, f).title}</li> : r.data === null ? <li>{t('dn_customer_finding')}</li> : r.data.length === 0 ? <li>{t('dn_customer_no_match')}</li> : null}
          {r.data?.map((c) => <li key={c.code} role="option" aria-selected="false" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ ...head, partner_code: c.code, partner_name: c.name }); setText([c.code, c.name].filter(Boolean).join(' — ')); setTyping(false); }}><b>{c.code}</b> — {c.name}{c.phone ? <small> ({c.phone})</small> : null}</li>)}
        </ul>
      )}
    </div>
  );
}
