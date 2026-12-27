// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — VIEW danh sách kệ và mã chưa xếp: đổi tên, đổi chỗ bằng nút hoặc kéo, tách kệ, chuyển kệ. ADAPT open-pos@104b3075:react/src/features/thietLap/ShelfLayoutPage.tsx.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { ShelfView } from '../../controller/stock/useShelf';
import { showQty, type Fmt } from '../../model/sale/money';
import { fold } from '../../model/stock/rows';
import { MAX_NAME, moveShelf, moveSku, type EditShelf } from '../../model/stock/shelf';

type Drag = { sku: string } | { shelf: number };
interface P { k: ShelfView; names: ReadonlyMap<string, string>; search: string; onSplit: (s: EditShelf, sku: string) => void; onMove: (sku: string, from: string | null) => void; onDelete: (s: EditShelf) => void; t: ShellT; f: Fmt }

export function ShelfList({ k, names, search, onSplit, onMove, onDelete, t, f }: P) {
  const [showUn, setShowUn] = useState(false);
  const drag = useRef<Drag | null>(null), box = useRef<HTMLDivElement>(null);
  const q = fold(search.trim()), hit = (sku: string) => q !== '' && fold(`${sku} ${k.stock?.products.get(sku)?.name ?? ''}`).includes(q);
  useEffect(() => { if (q) box.current?.querySelector('[data-hit]')?.scrollIntoView({ block: 'center' }); }, [q]);
  const over = (e: DragEvent) => { if (drag.current) e.preventDefault(); };
  const start = (d: Drag) => ({ draggable: true, onDragStart: (e: DragEvent) => { drag.current = d; e.dataTransfer.setData('text/plain', ''); }, onDragEnd: () => { drag.current = null; } });
  const drop = (e: DragEvent, at: number, before?: string) => {
    const d = drag.current;
    if (!d) return;
    e.preventDefault(); e.stopPropagation(); drag.current = null;
    k.edit('sku' in d ? moveSku(k.shelves, d.sku, k.shelves[at]!.id, before) : moveShelf(k.shelves, d.shelf, at));
  };
  const row = (sku: string, no: number | '', s: EditShelf | null, at = 0) => {
    const p = k.stock?.products.get(sku);
    return (
      <tr key={sku} data-hit={hit(sku) ? '' : undefined} onDragOver={s ? over : undefined} onDrop={s ? (e) => drop(e, at, sku) : undefined}>
        <td><span className="st-grip" title={t('ke_drag')} aria-label={t('ke_drag_sku', { sku })} {...start({ sku })}>≡</span></td>
        <td className="ks-num">{no}</td><td><b>{sku}</b></td>
        <td>{p ? p.name : <i>{names.has(sku) ? `${names.get(sku)} — ` : ''}{t('ke_unknown')}</i>}</td><td className="ks-num">{p ? showQty(p.qty, f) : ''}</td>
        <td className="st-acts">
          {s && s.skus[0] !== sku ? <><Btn size="sm" title={t('ke_split_hint')} aria-label={t('ke_split', { sku })} onClick={() => onSplit(s, sku)}>✂</Btn><Btn size="sm" title={t('ke_top_hint')} aria-label={t('ke_top', { sku })} onClick={() => k.edit(moveSku(k.shelves, sku, s.id, s.skus[0]))}>⤒</Btn></> : null}
          {!s || k.shelves.length > 1 ? <Btn size="sm" aria-label={t('ke_move', { sku })} onClick={() => onMove(sku, s?.id ?? null)}>{t('ke_move_short')}</Btn> : null}
        </td>
      </tr>
    );
  };
  let no = 0;
  return (
    <div className="st-shelves" ref={box}>
      {k.shelves.map((s, i) => {
        const from = no;
        no += s.skus.length; // số thứ tự chạy liền qua mọi kệ, kể cả kệ đang thu gọn
        return (
          <section key={s.id} className="st-shelf" aria-label={t('ke_shelf', { name: s.name })} onDragOver={over} onDrop={(e) => drop(e, i)}>
            <header>
              <span className="st-grip" title={t('ke_drag')} aria-label={t('ke_drag_shelf', { name: s.name })} {...start({ shelf: i })}>≡</span>
              <ShelfName key={s.name} value={s.name} label={t('ke_name')} onCommit={(name) => k.edit(k.shelves.map((x) => (x.id === s.id ? { ...x, name } : x)))} />
              <small>{t('ke_n', { n: s.skus.length })}</small><span className="ks-gap" />
              <Btn size="sm" aria-label={t('ke_up', { name: s.name })} disabled={i === 0} onClick={() => k.edit(moveShelf(k.shelves, i, i - 1))}>▲</Btn>
              <Btn size="sm" aria-label={t('ke_down', { name: s.name })} disabled={i === k.shelves.length - 1} onClick={() => k.edit(moveShelf(k.shelves, i, i + 1))}>▼</Btn>
              <Btn size="sm" aria-expanded={!s.closed} onClick={() => k.toggle(s)}>{t(s.closed ? 'ke_open' : 'ke_close')}</Btn>
              <Btn size="sm" aria-label={t('ke_del', { name: s.name })} onClick={() => onDelete(s)}>×</Btn>
            </header>
            {s.closed ? null : <table><tbody>{s.skus.length === 0 ? <tr><td className="ks-none">{t('ke_empty_shelf')}</td></tr> : s.skus.map((x, j) => row(x, from + j + 1, s, i))}</tbody></table>}
          </section>
        );
      })}
      {k.shelves.length > 0 && k.un.length > 0 ? (
        <section className="st-shelf" aria-label={t('ke_un')}>
          <header><b>{t('ke_un')} ({k.un.length})</b><small>{t('ke_un_hint')}</small><span className="ks-gap" /><Btn size="sm" aria-expanded={showUn} onClick={() => setShowUn(!showUn)}>{t(showUn ? 'ke_close' : 'ke_open')}</Btn></header>
          {showUn ? <table><tbody>{k.un.map((x) => row(x, '', null))}</tbody></table> : null}
        </section>
      ) : null}
    </div>
  );
}

/** Tên kệ chỉ ghi khi rời ô hoặc Enter; để trống thì giữ tên cũ. */
function ShelfName({ value, label, onCommit }: { value: string; label: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  return <input aria-label={label} maxLength={MAX_NAME} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    onBlur={() => { const x = v.trim(); if (x && x !== value) onCommit(x); else setV(value); }} />;
}
