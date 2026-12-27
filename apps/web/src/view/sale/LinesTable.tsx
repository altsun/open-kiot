// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW bảng hàng của hoá đơn. ADAPT open-pos@104b3075:react/src/features/sale/legacy/LegacyCartTable.tsx (thứ tự cột, dòng tổng hợp, không bớt dưới 1).
//   Đơn giá, thuế, chiết khấu, thành tiền là số máy chủ báo giá; chưa có báo giá của đúng giỏ này thì hiện mờ số cũ hoặc "…". Bỏ cột CK(%), HSD, Ghi chú: chưa có nguồn số ở máy chủ.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { State } from '@bizcity/web-shell/ui-kit';
import type { CartHandle } from '../../controller/sale/useCart';
import type { Sale } from '../../controller/sale/useSale';
import { isLocked, removeLine, setQty, setUnit, stepQty, type CartLine } from '../../model/sale/cart';
import { readQty, showMoney, showQty, sign, sumQty, type Fmt } from '../../model/sale/money';
import { sellable } from '../../model/sale/stock-guard';

interface Props { s: Sale; bad: string[]; t: ShellT; f: Fmt }

export function LinesTable({ s, bad, t, f }: Props) {
  const { tab, quote } = s;
  const { apply } = s.cart;
  if (tab.lines.length === 0) return <div className="ks-empty"><State kind="empty" title={t('empty')} desc={t('empty_hint')} /></div>;
  const q = quote.status === 'ok' ? quote.quote : quote.status === 'loading' ? quote.last : undefined;
  const byKey = new Map(q?.lines.map((l) => [l.line_key, l]));
  const locked = isLocked(tab);
  return (
    <div className="ks-lines">
      <table>
        <thead><tr>
          <th>{t('stt')}</th><th>{t('sku')}</th><th>{t('item')}</th><th>{t('qty')}</th><th>{t('unit')}</th><th className="ks-num">{t('price')}</th><th className="ks-num">{t('stock')}</th>
          <th className="ks-num">{t('tax_col')}</th><th className="ks-num">{t('discount')}</th><th className="ks-num">{t('amount')}</th><th />
        </tr></thead>
        <tbody data-stale={quote.status !== 'ok' || undefined}>
          {tab.lines.map((l, i) => {
            const p = byKey.get(l.key);
            const stock = sellable(s.cart.state, tab.id, l);
            return (
              <tr key={l.key} data-bad={bad.includes(l.key) || stock.over || undefined}>
                <td>{i + 1}</td>
                <td>{l.sku}</td>
                <td><b>{l.name}</b></td>
                <td><Qty line={l} locked={locked} apply={apply} t={t} f={f} /></td>
                <td>{l.units.length > 1
                  ? <select aria-label={t('unit_of', { name: l.name })} value={l.unit} disabled={locked} onChange={(e) => apply((c, env) => setUnit(c, l.key, e.target.value, env))}>{l.units.map((u) => <option key={u.unit}>{u.unit}</option>)}</select>
                  : l.unit}</td>
                <td className="ks-num">{p ? showMoney(p.unit_price_gross, f) : '…'}</td>
                <td className="ks-num" data-out={stock.over || undefined} title={sign(stock.heldElsewhere) > 0 ? t('held_elsewhere', { qty: showQty(stock.heldElsewhere, f) }) : undefined}>
                  {showQty(stock.qty, f)}{sign(stock.heldElsewhere) > 0 ? <small>(−{showQty(stock.heldElsewhere, f)})</small> : null}
                </td>
                <td className="ks-num">{p ? taxLabel(p.tax_code) : '…'}</td>
                <td className="ks-num">{p && sign(p.discount_gross) > 0 ? showMoney(p.discount_gross, f) : ''}</td>
                <td className="ks-num"><b>{p ? showMoney(p.gross, f) : '…'}</b></td>
                <td><button type="button" className="ks-x" disabled={locked} title={t('remove_line')} aria-label={t('remove', { name: l.name })} onClick={() => apply((c, e) => removeLine(c, l.key, e))}>×</button></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={3}>{t('sum_row')}</td><td className="ks-mid" data-testid="qty-total">{showQty(sumQty(tab.lines.map((l) => l.qty)), f)}</td><td colSpan={5} />
          <td className="ks-num">{q ? showMoney(q.totals.total, f) : '…'}</td><td />
        </tr></tfoot>
      </table>
    </div>
  );
}

/** R08 ⇒ 8%; mã không phải thuế suất (không chịu thuế…) ⇒ giữ mã. */
const taxLabel = (code: string) => { const m = /^R0*(\d+)$/.exec(code); return m ? `${m[1]}%` : code; };

function Qty({ line: l, locked, apply, t, f }: { line: CartLine; locked: boolean; apply: CartHandle['apply'] } & Pick<Props, 't' | 'f'>) {
  const shown = showQty(l.qty, f);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const v = readQty(text, f);
    if (v && v !== l.qty) apply((s, e) => setQty(s, l.key, v, e)); else setText(shown);
  };
  return (
    <span className="ks-qty">
      <button type="button" disabled={locked || l.qty === '1'} aria-label={t('less', { name: l.name })} onClick={() => apply((s, e) => stepQty(s, l.key, '-1', e))}>−</button>
      <input inputMode="numeric" aria-label={t('qty_of', { name: l.name })} value={text} disabled={locked} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)}
        onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
      <button type="button" disabled={locked} aria-label={t('more', { name: l.name })} onClick={() => apply((s, e) => stepQty(s, l.key, '1', e))}>+</button>
    </span>
  );
}
