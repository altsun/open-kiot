// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — VIEW hộp khai một đợt voucher. Đợt đã phát mã thì mức giảm, phạm vi, người phát, đơn tối thiểu khoá lại, như máy chủ.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { KeyedCall } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { campaignBody, campaignForm, emptyCampaign, type Campaign, type CampaignForm, type VoucherAdminApi } from '../../model/voucher/admin';
import { PickItems } from './PickItems';

interface Props { api: VoucherAdminApi; call: KeyedCall; quay: string; today: string; row: Campaign | null; onSaved: (c: Campaign) => void; onClose: () => void; t: ShellT; f: Fmt }

export function CampaignSheet({ api, call, quay, today, row, onSaved, onClose, t, f }: Props) {
  const [x, setX] = useState<CampaignForm>(() => (row ? campaignForm(row) : emptyCampaign(today))), [busy, setBusy] = useState(false), [say, setSay] = useState('');
  const fixed = (row?.stats.issued ?? 0) > 0, set = (p: Partial<CampaignForm>) => { setX((v) => ({ ...v, ...p })); setSay(''); };
  const save = async () => {
    const r = campaignBody(x, f, row?.auto_rule ?? null);
    if ('bad' in r) return setSay(t(`va_bad.${r.bad}`));
    setBusy(true);
    try { onSaved(await api.save(r.body, row?.id)); } catch (e) { const m = cashierError(e, [], t, f); setSay([m.title, m.hint].filter(Boolean).join('. ')); setBusy(false); }
  };
  const text = (k: 'code' | 'name' | 'brand_partner' | 'payment_method' | 'discount_value' | 'max_discount' | 'min_order' | 'branches' | 'per_customer' | 'valid_days' | 'auto_qty' | 'note', label: string, lock = false, max = 200) =>
    <label>{label}<input value={x[k]} maxLength={max} disabled={lock && fixed} autoComplete="off" onChange={(e) => set({ [k]: e.target.value })} /></label>;
  const pick = <K extends 'kind' | 'issuer' | 'discount_type'>(k: K, label: string, options: readonly CampaignForm[K][]) =>
    <label>{label}<select value={x[k]} disabled={fixed} onChange={(e) => set({ [k]: e.target.value })}>{options.map((o) => <option key={o} value={o}>{t(`va_${k}.${o}`)}</option>)}</select></label>;
  return (
    <Sheet open title={row ? t('va_edit', { code: row.code }) : t('va_new')} onClose={onClose} footer={<><Btn onClick={onClose}>{t('va_close')}</Btn><Btn tone="primary" disabled={busy} onClick={() => void save()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {fixed ? <p>{t('va_fixed', { n: row!.stats.issued })}</p> : null}
        {text('code', t('va_code'), true, 40)}{text('name', t('va_name'))}
        {pick('kind', t('va_kind'), ['cash', 'next_purchase'])}
        {x.kind === 'next_purchase' ? <PickItems call={call} quay={quay} label={t('va_items')} ids={x.item_ids} disabled={fixed} onChange={(item_ids) => set({ item_ids })} t={t} /> : null}
        {pick('issuer', t('va_issuer'), ['shop', 'brand'])}
        {x.issuer === 'brand' ? <>{text('brand_partner', t('va_partner'), true, 64)}{text('payment_method', t('va_method'), true, 32)}</> : null}
        {pick('discount_type', t('va_type'), ['amount', 'percent'])}
        {text('discount_value', t(x.discount_type === 'percent' ? 'va_percent' : 'va_amount'), true, 20)}
        {x.discount_type === 'percent' ? text('max_discount', t('va_max'), true, 20) : null}
        {text('min_order', t('va_min'), true, 20)}
        {text('per_customer', t('va_per'), false, 5)}{text('branches', t('va_branches'), false, 2000)}
        <label>{t('va_from')}<input type="date" value={x.valid_from} onChange={(e) => set({ valid_from: e.target.value })} /></label>
        <label>{t('va_to')}<input type="date" value={x.valid_to} onChange={(e) => set({ valid_to: e.target.value })} /></label>
        {text('valid_days', t('va_days'), false, 5)}
        <label><span><input type="checkbox" checked={x.auto} onChange={(e) => set({ auto: e.target.checked })} /> {t('va_auto')}</span></label>
        {x.auto ? <><PickItems call={call} quay={quay} label={t('va_auto_items')} ids={x.auto_items} onChange={(auto_items) => set({ auto_items })} t={t} />{text('auto_qty', t('va_auto_qty'), false, 12)}</> : null}
        {text('note', t('va_note'), false, 1000)}
        {say ? <p role="alert">{say}</p> : null}
      </form>
    </Sheet>
  );
}
