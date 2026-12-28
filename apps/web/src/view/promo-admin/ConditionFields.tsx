// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:27 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — VIEW điều kiện áp, kho quà chung và hạn mức của chương trình khuyến mại.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../../model/http';
import { FIELDS, type PromoForm } from '../../model/promo-admin/program';
import type { SaleSource } from '../../model/sale/extras';
import { PickItems } from '../voucher/PickItems';

type Text = 'min_order_total' | 'pool_key' | 'cap_pct' | 'gift_total' | 'gift_shop' | 'qty_total' | 'qty_shop' | 'budget' | 'time_start' | 'time_end';
export function ConditionFields({ call, quay, sources, x, onChange, t }: { call: KeyedCall; quay: string; sources: readonly SaleSource[]; x: PromoForm; onChange: (p: Partial<PromoForm>) => void; t: ShellT }) {
  const text = (k: Text, label: string, type = 'text') => <label>{label}<input type={type} value={x[k]} maxLength={64} autoComplete="off" onChange={(e) => onChange({ [k]: e.target.value })} /></label>;
  const boxes = <V extends string | number>(label: string, all: readonly { v: V; label: string }[], on: readonly V[], put: (v: V[]) => void) => (
    <fieldset><legend>{label}</legend>{all.map((o) => <label key={o.v}><span><input type="checkbox" checked={on.includes(o.v)} onChange={(e) => put(e.target.checked ? [...on, o.v] : on.filter((v) => v !== o.v))} /> {o.label}</span></label>)}</fieldset>
  );
  const channels = [...sources.map((s) => ({ v: s.code, label: s.name })), ...x.channels.filter((c) => !sources.some((s) => s.code === c)).map((v) => ({ v, label: v }))];
  return (
    <>
      <details>
        <summary>{t('pa_conditions')}</summary>
        {text('min_order_total', t('pa_floor'))}
        <PickItems call={call} quay={quay} label={t('pa_scope')} ids={x.scope_items} onChange={(scope_items) => onChange({ scope_items })} t={t} />
        {boxes(t('pa_weekdays'), [1, 2, 3, 4, 5, 6, 7].map((v) => ({ v, label: t(`pa_day.${v}`) })), x.weekdays, (weekdays) => onChange({ weekdays }))}
        {text('time_start', t('pa_time_from'), 'time')}{text('time_end', t('pa_time_to'), 'time')}
        <label>{t('pa_birthday')}<select value={x.birthday} onChange={(e) => onChange({ birthday: e.target.value as PromoForm['birthday'] })}><option value="">{t('pa_birthday.none')}</option>{(['day', 'week', 'month'] as const).map((b) => <option key={b} value={b}>{t(`pa_birthday.${b}`)}</option>)}</select></label>
        {boxes(t('pa_kinds'), (['offline', 'online'] as const).map((v) => ({ v, label: t(`pa_kinds.${v}`) })), x.channel_kinds, (channel_kinds) => onChange({ channel_kinds }))}
        {channels.length ? boxes(t('pa_channels'), channels, x.channels, (v) => onChange({ channels: v })) : null}
        {boxes(t('pa_need'), FIELDS.map((v) => ({ v, label: t(`pa_need.${v}`) })), x.require_customer, (require_customer) => onChange({ require_customer }))}
      </details>
      <details>
        <summary>{t('pa_limits')}</summary>
        <p>{t('pa_limits_hint')}</p>
        {text('gift_total', t('pa_gift_total'))}{text('gift_shop', t('pa_gift_shop'))}{text('qty_total', t('pa_qty_total'))}{text('qty_shop', t('pa_qty_shop'))}{text('budget', t('pa_budget'))}
        <label>{t('pa_pool')}<select value={x.pool} onChange={(e) => onChange({ pool: e.target.value as PromoForm['pool'] })}><option value="">{t('pa_pool.none')}</option><option value="shared">{t('pa_pool.shared')}</option><option value="own">{t('pa_pool.own')}</option></select></label>
        {x.pool ? text('pool_key', t('pa_pool_key')) : null}
        {x.kind === 'bundle_combo' ? <label>{t('pa_cap')}<select value={x.cap} onChange={(e) => onChange({ cap: e.target.value as PromoForm['cap'] })}><option value="">{t('pa_cap.default')}</option><option value="pct">{t('pa_cap.pct')}</option><option value="none">{t('pa_cap.none')}</option></select></label> : null}
        {x.kind === 'bundle_combo' && x.cap === 'pct' ? text('cap_pct', t('pa_cap_pct')) : null}
      </details>
    </>
  );
}
