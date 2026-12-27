// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:59 PM Johnny Chu - Chu Hoàng Anh] L1-KM — VIEW bảng Chọn quà tặng / giá khuyến mãi: lọc, chọn, hoàn tác, Enter để thanh toán. ADAPT open-pos@104b3075:react/src/features/promotions/PromotionDialog.tsx trên Sheet của lõi.
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { isLocked } from '../../model/sale/cart';
import { showQty, type Fmt } from '../../model/sale/money';
import { filterRows, type PromoRow } from '../../model/sale/promo';
import { rowKind, rowTitle } from './PromoPanel';

/** Enter vừa mở bảng không được bấm luôn "Tiến hành thanh toán". */
const HOLD_ENTER_MS = 500;
type Notice = { kind: 'on' | 'off' | 'no'; title: string; detail: string; undo?: string };

export function PromoSheet({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const p = s.promo, locked = isLocked(s.tab);
  const [text, setText] = useState('');
  const [note, setNote] = useState<Notice | null>(null);
  const openedAt = useRef(Date.now());
  const visible = filterRows(p.rows, text);
  const ok = p.ready && !locked && s.tab.lines.length > 0 && p.pending === 0;
  const proceed = () => { if (ok) s.payReviewed(); };
  const press = (r: PromoRow) => {
    const detail = `${r.name}, ${rowTitle(r, t)}`;
    if (locked) return setNote({ kind: 'no', title: t('promo_locked'), detail: '' });
    if (r.blocked && !r.selected) return setNote({ kind: 'no', title: t('promo_cannot'), detail: t(`promo_block_${r.blocked}`) });
    if (!p.ready) return;
    p.toggle(r.key);
    setNote(r.selected ? { kind: 'off', title: t('promo_removed'), detail, undo: r.key } : { kind: 'on', title: t('promo_applied'), detail });
  };
  const undo = note?.undo;
  return (
    <Sheet open title={t('promo_title')} onClose={p.closeSheet}
      footer={<><Btn onClick={() => { p.closeSheet(); if (!p.panel) p.togglePanel(); }}>{t('promo_extras')}</Btn><Btn onClick={p.closeSheet}>{t('o_close')}</Btn><Btn tone="primary" disabled={!ok} onClick={proceed}>{t('promo_go')}</Btn></>}>
      <div className="ks-form" data-testid="promo-table" onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.repeat || e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        if (Date.now() - openedAt.current >= HOLD_ENTER_MS) proceed();
      }}>
        {p.next ? <small role="status">{t('promo_check')}</small> : null}
        <small>{t('promo_sum', { rows: p.rows.length, on: p.rows.filter((r) => r.selected).length })}{text.trim() ? ` · ${t('promo_filtered', { n: visible.length })}` : ''}</small>
        {note ? <p className="ks-note" data-kind={note.kind} role="status"><b>{note.title}</b> {note.detail} {undo ? <Btn size="sm" onClick={() => { const r = p.rows.find((x) => x.key === undo); if (r) press(r); }}>{t('promo_again')}</Btn> : null}</p> : null}
        <input autoFocus aria-label={t('promo_filter')} placeholder={t('promo_filter_ph')} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="ks-lines">
          <table aria-label={t('promo')}>
            <thead><tr><th>{t('promo_pick')}</th><th>{t('promo_kind')}</th><th>{t('sku')}</th><th>{t('item')}</th><th>{t('unit')}</th><th className="ks-num">{t('promo_qty')}</th></tr></thead>
            <tbody data-stale={!p.ready || undefined}>
              {visible.map((r) => (
                <tr key={r.key} data-on={r.selected || undefined} title={r.blocked && !r.selected ? t(`promo_block_${r.blocked}`) : undefined} onClick={() => press(r)}>
                  <td><input type="checkbox" checked={r.selected} disabled={locked || (r.blocked !== '' && !r.selected)} aria-label={t('promo_pick_of', { name: r.name, item: rowTitle(r, t) })} onClick={(e) => e.stopPropagation()} onChange={() => press(r)} /></td>
                  <td><span className="ks-tag">{rowKind(r, t, f)}</span></td><td>{r.sku}</td>
                  <td>{rowTitle(r, t)}<small>{r.name}{r.choice_group ? ` · ${t('promo_one_of')}` : ''}</small></td><td>{r.unit}</td>
                  <td className="ks-num">{r.type === 'discount' ? '' : showQty(r.gift_qty, f)}</td>
                </tr>
              ))}
              {visible.length === 0 ? <tr><td colSpan={6}>{p.rows.length === 0 ? t('promo_nothing') : t('promo_no_match', { text: text.trim() })}</td></tr> : null}
            </tbody>
          </table>
        </div>
        {p.pending > 0 ? <p role="alert" className="ks-warn">{t('promo_pending')}</p> : null}
      </div>
    </Sheet>
  );
}
