// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 07:12 PM Johnny Chu - Chu Hoàng Anh] MM-7 — nêu mã quét chưa vào giỏ vì máy chủ không trả lời.
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW ô "Tìm sản phẩm" + bảng gợi ý 7 cột. ADAPT open-pos@104b3075:react/src/features/sale/legacy/LegacyProductSearch.tsx (bấm dòng = chọn, bấm đúp = thêm ngay, Chọn / Chọn và thoát / Thoát).
import { useEffect, useRef, type RefObject } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { defaultUnit } from '../../model/sale/cart';
import { cashierError } from '../../model/sale/errors';
import { lotBad, lotText } from '../../model/sale/lot';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';

interface Props { search: Sale['search']; notAdded: Sale['notAdded']; inputRef: RefObject<HTMLInputElement>; t: ShellT; f: Fmt }

/** Câu báo vì sao chưa thêm được (stockGuard.ts của OpenPOS). */
export function whyNot(b: NonNullable<Sale['notAdded']>, t: ShellT, f: Fmt): string {
  switch (b.code) {
    case 'gone': return t('add_gone', { items: b.items.map((x) => t('add_gone_item', x)).join('; ') });
    case 'locked': return t('tab_locked');
    case 'not_for_sale': return t('add_not_for_sale', { name: b.name });
    case 'no_tax': return t('add_no_tax', { name: b.name });
    case 'no_price': return t('add_no_price', { name: b.name, unit: b.unit });
    case 'out': return t('add_out', { name: b.name });
    case 'short': return t('add_short', { name: b.name, available: showQty(b.available, f), unit: b.unit });
    case 'held': return t('add_held', { name: b.name, available: showQty(b.available, f), where: b.where.map((h) => t('add_held_by', { no: h.no, qty: showQty(h.qty, f) })).join(', ') });
  }
}

export function SearchBox({ search: s, notAdded, inputRef, t, f }: Props) {
  const open = s.items !== null;
  // Bấm ra ngoài thì đóng bảng, chữ đang gõ giữ nguyên
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(s.close);
  close.current = s.close;
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close.current(); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  const found = s.note ? (s.note.kind === 'not-found' ? t('not_found', { q: s.note.q }) : s.note.kind === 'left' ? t('found_left', { q: s.note.q }) : s.note.kind === 'many' ? t('found_many', { q: s.note.q, no: s.note.no }) : cashierError(s.note.error, [], t, f).title) : null;
  const note = [found, notAdded ? whyNot(notAdded, t, f) : null].filter(Boolean).join(' ');
  return (
    <div className="ks-search" ref={box}>
      <label className="ks-field"><span>{t('search')}</span>
        <input ref={inputRef} type="text" role="combobox" aria-expanded={open} aria-controls="ks-found" aria-autocomplete="list" autoComplete="off" spellCheck={false}
          aria-activedescendant={s.items?.length ? `ks-found-${s.cursor}` : undefined} placeholder={t('search_ph')} value={s.text}
          onChange={(e) => s.setText(e.target.value)} onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); s.enter(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); s.move(1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); s.move(-1); }
            else if (e.key === 'Escape') s.clear();
          }} />
      </label>
      {s.waiting > 0 ? <span className="ks-status" role="status">{t('adding', { n: s.waiting })}</span> : null}
      {note ? <p className="ks-warn" role="alert">{note}</p> : null}
      {s.failed ? <p className="ks-warn" role="alert" data-testid="scan-failed">{t('found_failed', { why: cashierError(s.failed.error, [], t, f).title.replace(/\.$/, ''), q: s.failed.codes.join(', ') })}</p> : null}
      {s.lot ? <p className={lotBad(s.lot.lot) ? 'ks-warn' : 'ks-status'} role={lotBad(s.lot.lot) ? 'alert' : 'status'} data-testid="scanned-lot">{t('lot_scan', { name: s.lot.name, lot: lotText(s.lot.lot, t, f) })}</p> : null}
      {open ? (
        <div className="ks-found" onMouseDown={(e) => e.preventDefault()}>
          <table id="ks-found" role="listbox" aria-label={t('found')}>
            <thead><tr><th>{t('stt')}</th><th>{t('sku')}</th><th>{t('item')}</th><th>{t('unit')}</th><th className="ks-num">{t('stock_col')}</th><th className="ks-num">{t('price')}</th><th>{t('note')}</th></tr></thead>
            <tbody>
              {s.items!.map((it, i) => {
                const unit = defaultUnit(it.units);
                const price = it.units.find((u) => u.unit === unit)?.price_gross ?? null;
                const out = sign(it.qty_available) <= 0;
                return (
                  <tr key={it.item_id} id={`ks-found-${i}`} role="option" aria-selected={i === s.cursor} data-picked={s.picked.includes(it.item_id) || undefined}
                    onMouseEnter={() => s.setCursor(i)} onClick={(e) => { if (e.detail <= 1) s.togglePick(it.item_id); }} onDoubleClick={() => s.add([it])}>
                    <td>{i + 1}</td><td>{it.sku}</td><td>{it.name}</td><td>{unit}</td>
                    <td className="ks-num" data-out={out || undefined}>{showQty(it.qty_available, f)}</td>
                    <td className="ks-num">{price === null ? t('no_price') : showMoney(price, f)}</td>
                    <td>{[it.not_for_sale ? t('not_for_sale') : it.tax_code === null || price === null ? t('not_sellable') : out ? t('out_of_stock') : '', it.lot ? lotText(it.lot, t, f) : ''].filter(Boolean).join(' · ')}</td>
                  </tr>
                );
              })}
              {s.items!.length === 0 ? <tr><td colSpan={7} className="ks-none">{t('none_found')}</td></tr> : null}
            </tbody>
          </table>
          {s.items!.length > 0 ? (
            <div className="ks-found-foot">
              <Btn size="sm" tone="primary" disabled={!s.picked.length} onClick={() => s.addPicked(true)}>{t('pick')}</Btn>
              <Btn size="sm" disabled={!s.picked.length} onClick={() => s.addPicked(false)}>{t('pick_close')}</Btn>
              <Btn size="sm" onClick={s.clear}>{t('exit')}</Btn>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
