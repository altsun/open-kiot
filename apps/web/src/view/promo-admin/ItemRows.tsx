// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:27 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — VIEW danh sách mặt hàng kèm ĐVT và số lượng: hàng phải mua, quà, hàng trong bộ.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useItems } from '../../controller/promo-admin/useItems';
import type { KeyedCall } from '../../model/http';
import type { RowForm } from '../../model/promo-admin/rules';
import { PickItems } from '../voucher/PickItems';

export function UnitPick({ label, value, units, onChange, t }: { label: string; value: string; units: readonly { unit: string }[]; onChange: (u: string) => void; t: ShellT }) {
  const all = [...new Set([...units.map((u) => u.unit), value].filter(Boolean))];
  return <label>{label}<select value={value} onChange={(e) => onChange(e.target.value)}><option value="">{t('pa_unit_base')}</option>{all.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>;
}
export function ItemRows({ call, quay, label, rows, onChange, t }: { call: KeyedCall; quay: string; label: string; rows: RowForm[]; onChange: (rows: RowForm[]) => void; t: ShellT }) {
  const known = useItems(call, quay, rows.map((r) => r.item_id)), put = (id: string, p: Partial<RowForm>) => onChange(rows.map((r) => (r.item_id === id ? { ...r, ...p } : r)));
  return (
    <>
      <PickItems call={call} quay={quay} label={label} ids={rows.map((r) => r.item_id)} onChange={(ids) => onChange(ids.map((id) => rows.find((r) => r.item_id === id) ?? { item_id: id, unit: '', qty: '1' }))} t={t} />
      {rows.map((r) => { const name = known[r.item_id]?.name ?? r.item_id; return (
        <div key={r.item_id} className="ks-filters">
          <label>{t('pa_qty_of', { list: label, name })}<input value={r.qty} maxLength={15} onChange={(e) => put(r.item_id, { qty: e.target.value })} /></label>
          <UnitPick label={t('pa_unit_of', { list: label, name })} value={r.unit} units={known[r.item_id]?.units ?? []} onChange={(unit) => put(r.item_id, { unit })} t={t} />
        </div>
      ); })}
    </>
  );
}
