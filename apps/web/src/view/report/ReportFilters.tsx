// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — VIEW ô lọc của các báo cáo: khoảng ngày, chọn nhanh, loại, ô tìm, hình thức thu, cây danh mục. ADAPT open-pos@104b3075:react/src/features/reports/filters.tsx.
import { useState } from 'react';
import { DateInput } from '@bizcity/web-shell/filter-kit';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { expandGroups, groupTree, type ItemGroup } from '@open-kiot/retail-kernel';
import type { MethodSum } from '../../model/report/api';
import { methodName } from '../../model/report/columns';
import { show, type Words } from '../../model/report/grid';
import { QUICK_RANGES, quickRange, type ReportRange } from '../../model/report/range';
import { KINDS, type Kind } from '../../model/report/route';
import { matches } from '../../model/stock/rows';
import { vnToday } from '../stock/parts';

type P<T> = { value: T; onChange: (x: T) => void; w: Words };
/** Giữ nguyên khoảng người dùng chọn, kể cả khi sai: màn báo lỗi chứ không tự đổi ngày. */
export function RangePick({ value, onChange, quick, w: { t } }: P<ReportRange> & { quick?: boolean }) {
  const today = vnToday();
  return (
    <>
      <label className="bz-field">{t('fund_from')}<DateInput value={value.from} max={today} today={today} onValueChange={(x) => onChange({ from: x, to: value.to })} /></label>
      <label className="bz-field">{t('fund_to')}<DateInput value={value.to} max={today} today={today} onValueChange={(x) => onChange({ from: value.from, to: x })} /></label>
      {quick ? <span role="group" aria-label={t('rp_quick')} className="ks-chips">{QUICK_RANGES.map((k) => { const r = quickRange(k, today); return <Btn key={k} aria-pressed={r.from === value.from && r.to === value.to} onClick={() => onChange(r)}>{t(`rp_quick_${k}`)}</Btn>; })}</span> : null}
    </>
  );
}
export const KindPick = ({ value, onChange, w: { t } }: P<Kind>) => <label className="bz-field">{t('rp_kind')}<select value={value} onChange={(e) => onChange(e.target.value as Kind)}>{KINDS.map((k) => <option key={k} value={k}>{t(`rp_kind_${k}`)}</option>)}</select></label>;
/** Máy chủ tìm trên cả khoảng: gõ xong bấm Enter hoặc nút Tìm mới hỏi. */
export function SearchBox({ value, onChange, hint, w: { t } }: P<string> & { hint: string }) {
  const [text, setText] = useState(value);
  return <form role="search" className="ks-pick" onSubmit={(e) => { e.preventDefault(); onChange(text.trim()); }}><input type="search" autoComplete="off" maxLength={100} aria-label={t('rp_search')} placeholder={t(hint)} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('rp_find')}</Btn></form>;
}
export const MethodPick = ({ all, value, onChange, w }: P<string> & { all: readonly MethodSum[] }) => (all.length === 0 ? null : (
  <div role="group" aria-label={w.t('rp_by_method')} className="ks-chips">
    <Btn size="sm" aria-pressed={value === ''} tone={value === '' ? 'primary' : undefined} onClick={() => onChange('')}>{w.t('rp_method_all')}</Btn>
    {all.map((m) => <Btn key={m.method} size="sm" aria-pressed={value === m.method} tone={value === m.method ? 'primary' : undefined} onClick={() => onChange(m.method)}>{methodName(m.method, w)}: {show('money', m.amount, w.f)}</Btn>)}
  </div>
));

/** Không chọn nhóm nào = mọi nhóm; chọn nhóm cha gồm cả nhóm con. */
export function GroupTree({ all, value, onChange, w: { t, f } }: P<readonly string[]> & { all: readonly ItemGroup[] }) {
  const [q, setQ] = useState(''), nodes = groupTree(all), covered = new Set(expandGroups(value, all)), roots = nodes.filter((n) => n.depth === 0).map((n) => n.group.code), n = (x: number) => show('qty', String(x), f);
  const full = roots.length > 0 && roots.every((c) => value.includes(c));
  return (
    <aside className="ks-card" aria-label={t('rp_groups')}>
      <h2>{t('rp_groups')}</h2><small>{value.length ? t('rp_groups_n', { n: n(value.length), all: n(covered.size) }) : t('rp_groups_all')}</small>
      {nodes.length === 0 ? <p className="ks-none">{t('st_groups_none')}</p> : (
        <>
          <input type="search" autoComplete="off" aria-label={t('rp_groups_find')} placeholder={t('rp_groups_find')} value={q} onChange={(e) => setQ(e.target.value)} />
          <Btn size="sm" onClick={() => onChange(full ? [] : roots)}>{t(full ? 'st_groups_clear' : 'st_groups_pick')}</Btn>
          <ul>{nodes.filter((x) => matches(x.group.name, q)).map(({ group: g, depth, path }) => {
            const on = value.includes(g.code), implied = !on && covered.has(g.code);
            return <li key={g.code} title={path} style={{ paddingLeft: q ? 0 : depth * 16 }}><label><input type="checkbox" checked={on || implied} disabled={implied} onChange={() => onChange(on ? value.filter((c) => c !== g.code) : [...value, g.code].sort())} /><span>{g.name}</span>{implied ? <small>{t('rp_groups_in')}</small> : null}</label></li>;
          })}</ul>
        </>
      )}
    </aside>
  );
}
