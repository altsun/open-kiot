// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — VIEW hộp lý do giảm tay và hộp thêm quà ngoài CTKM. ADAPT open-pos@104b3075:react/src/features/sale/legacy/{ReasonDialog,ManualGiftDialog}.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useGiftStock } from '../../controller/sale/useGiftStock';
import type { Sale } from '../../controller/sale/useSale';
import type { KeyedCall } from '../../model/http';
import { decimalsOf, defaultUnit, type FoundItem } from '../../model/sale/cart';
import { REASON_MAX, cleanReason } from '../../model/sale/manual';
import { readSaleQty, showQty, type Fmt } from '../../model/sale/money';
import { cashierError } from '../../model/sale/errors';

function ReasonField({ label, value, onChange, onEnter, autoFocus, t }: { label: string; value: string; onChange: (v: string) => void; onEnter?: () => void; autoFocus?: boolean; t: ShellT }) {
  return (
    <label>{label}
      <textarea rows={3} maxLength={REASON_MAX} autoFocus={autoFocus} value={value} placeholder={t('reason_ph')} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (onEnter && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onEnter(); } }} />
      <small>{value.trim().length}/{REASON_MAX}</small>
    </label>
  );
}

export function ReasonSheet({ initial, title, note, saveLabel, onSave, onClose, t }: { initial: string; title: string; note?: string; saveLabel?: string; onSave: (reason: string) => void; onClose: () => void; t: ShellT }) {
  const [text, setText] = useState(initial);
  const reason = cleanReason(text);
  const save = () => { if (reason) onSave(reason); };
  return (
    <Sheet open title={title} onClose={onClose} footer={<><Btn onClick={onClose}>{t('cancel')}</Btn><Btn tone="primary" disabled={!reason} onClick={save}>{saveLabel ?? t('save')}</Btn></>}>
      <div className="ks-form">{note ? <small>{note}</small> : null}<ReasonField label={t('reason')} value={text} onChange={setText} onEnter={save} autoFocus t={t} /></div>
    </Sheet>
  );
}

/** Hạ quà chương trình: số chỉ đổi khi có lý do (LegacyCartTable.tsx:391 của OpenPOS). */
export function LowerGiftSheet({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const { lowering: x, reasonOf, saveLower, closeLower } = s.promo;
  return x ? <ReasonSheet key={x.gift.key} title={t('lower_title', { name: x.gift.item_name })} note={t('lower_note', { qty: x.qty, max: showQty(x.gift.entitled, f) })} saveLabel={t('lower_save')} initial={reasonOf(x.gift.key) ?? ''} onSave={saveLower} onClose={closeLower} t={t} /> : null;
}

export function GiftSheet({ call, quay, s, t, f }: { call: KeyedCall; quay: string; s: Sale; t: ShellT; f: Fmt }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<FoundItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [item, setItem] = useState<FoundItem | null>(null);
  const [unit, setUnit] = useState('');
  const [qtyText, setQtyText] = useState('1');
  const [reasonText, setReasonText] = useState('');
  const gift = useGiftStock(call, quay, item ? [item.item_id] : null).data, own = gift?.gift_kho ? gift.items[0]?.gift_qty : undefined; // L2-KHO-QUA-BAN: có kho quà riêng thì quà trừ kho đó
  const decimals = item ? decimalsOf({ unit, units: item.units }) : 0, qty = readSaleQty(qtyText, decimals, f);
  const reason = cleanReason(reasonText);
  const problem = !item ? t('gift_pick') : item.not_for_sale ? t('add_not_for_sale', { name: item.name }) : item.tax_code === null ? t('add_no_tax', { name: item.name }) : !qty ? t(decimals ? 'gift_qty_decimal' : 'gift_qty') : !reason ? t('gift_reason') : null;
  const find = () => { setError(null); s.findItems(q).then((r) => { if (r.length === 1) pick(r[0]!); else setFound(r); }, setError); };
  const pick = (it: FoundItem) => { setItem(it); setUnit(defaultUnit(it.units)); setFound(null); };
  const save = () => { if (!problem && item && qty && reason) s.addGift(item, { unit, qty, reason }); };
  return (
    <Sheet open title={t('gift_title')} onClose={s.closeManual} error={error ? cashierError(error, [], t, f).title : item ? problem : null}
      footer={<><Btn onClick={s.closeManual}>{t('cancel')}</Btn><Btn tone="primary" disabled={problem !== null} onClick={save}>{t('gift_add')}</Btn></>}>
      <div className="ks-form">
        <small>{t('gift_hint')}</small>
        <label>{t('gift_item')}
          <input autoFocus autoComplete="off" value={q} placeholder={t('gift_search_ph')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim()) find(); } }} />
        </label>
        {found ? <div className="ks-gift-found">{found.map((it) => <Btn key={it.item_id} size="sm" onClick={() => pick(it)}>{it.sku} · {it.name}</Btn>)}{found.length ? null : <small>{t('none_found')}</small>}</div> : null}
        {item ? <p><b>{item.sku}</b> · {item.name} · {own === undefined ? <>{t('stock')} {showQty(item.qty_available, f)}</> : <span data-testid="gift-stock">{t('gs_stock')} {showQty(own, f)}</span>}</p> : <small>{t('gift_pick')}</small>}
        {gift?.issue ? <p role="alert" className="ks-warn">{t('gs_issue', { why: gift.issue })}</p> : null}
        {item ? <label>{t('unit')}<select value={unit} onChange={(e) => setUnit(e.target.value)}>{item.units.map((u) => <option key={u.unit}>{u.unit}</option>)}</select></label> : null}
        <label>{t('gift_qty_label')}<input inputMode={decimals ? 'decimal' : 'numeric'} value={qtyText} onChange={(e) => setQtyText(e.target.value)} /></label>
        <ReasonField label={t('gift_reason_label')} value={reasonText} onChange={setReasonText} t={t} />
      </div>
    </Sheet>
  );
}
