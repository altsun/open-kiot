// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:27 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — VIEW hộp khai một chương trình khuyến mại. Khoá gửi giữ theo nội dung: mất trả lời rồi bấm lại không thành hai chương trình.
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { newId, type KeyedCall } from '../../model/http';
import { newPromo, promoBody, promoForm, withKind, type Promo, type PromoAdminApi, type PromoForm } from '../../model/promo-admin/program';
import { newRule, PROMO_KINDS, RULES_OF, single, type PromoKind, type RuleForm } from '../../model/promo-admin/rules';
import { cashierError } from '../../model/sale/errors';
import type { SaleSource } from '../../model/sale/extras';
import type { Fmt } from '../../model/sale/money';
import { ConditionFields } from './ConditionFields';
import { RuleFields } from './RuleFields';

interface Props { api: PromoAdminApi; call: KeyedCall; quay: string; sources: readonly SaleSource[]; row: Promo | null; onSaved: (p: Promo) => void; onClose: () => void; t: ShellT; f: Fmt }
export function PromoSheet({ api, call, quay, sources, row, onSaved, onClose, t, f }: Props) {
  const [x, setX] = useState<PromoForm>(() => (row ? promoForm(row, f) : newPromo())), [busy, setBusy] = useState(false), [say, setSay] = useState(''), sent = useRef<{ body: string; key: string } | null>(null);
  const set = (p: Partial<PromoForm>) => { setX((v) => ({ ...v, ...p })); setSay(''); }, rule = (id: string, p: Partial<RuleForm>) => set({ rules: x.rules.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const save = async () => {
    const r = promoBody(x, f, row);
    if ('bad' in r) return setSay(r.n ? t('pa_bad_rule', { n: r.n, what: t(`pa_bad.${r.bad}`) }) : t(`pa_bad.${r.bad}`));
    const body = JSON.stringify(r.body);
    if (sent.current?.body !== body) sent.current = { body, key: newId() };
    setBusy(true);
    try { onSaved(await api.save(r.body, row, sent.current.key)); } catch (e) { const m = cashierError(e, [], t, f); setSay([m.title, m.hint].filter(Boolean).join('. ')); setBusy(false); }
  };
  const check = (k: 'active' | 'auto_apply' | 'allow_stack') => <label><span><input type="checkbox" checked={x[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {t(`pa_${k}`)}</span></label>;
  return (
    <Sheet open title={row ? t('pa_edit', { code: row.code }) : t('pa_new')} onClose={onClose} footer={<><Btn onClick={onClose}>{t('va_close')}</Btn><Btn tone="primary" disabled={busy} onClick={() => void save()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label>{t('pa_kind')}<select value={x.kind} onChange={(e) => { setSay(''); setX((v) => withKind(v, e.target.value as PromoKind)); }}>{PROMO_KINDS.map((k) => <option key={k} value={k}>{t(`pa_kind.${k}`)}</option>)}</select></label>
        <label>{t(x.kind === 'voucher' ? 'pa_voucher_code' : 'pa_code')}<input value={x.code} maxLength={40} autoComplete="off" onChange={(e) => set({ code: e.target.value })} /></label>
        <label>{t('pa_name')}<input value={x.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} /></label>
        {check('active')}{x.kind === 'voucher' ? null : check('auto_apply')}{check('allow_stack')}
        <label>{t('la_from')}<input type="date" value={x.from} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>{t('la_to')}<input type="date" value={x.to} onChange={(e) => set({ to: e.target.value })} /></label>
        <label>{t('la_branches')}<input value={x.branches} maxLength={2000} onChange={(e) => set({ branches: e.target.value })} /></label>
        {x.rules.map((r, i) => <RuleFields key={r.id} call={call} quay={quay} n={i + 1} rule={r} onChange={(p) => rule(r.id, p)} onDrop={x.rules.length > 1 ? () => set({ rules: x.rules.filter((v) => v.id !== r.id) }) : null} t={t} />)}
        {single(x.kind) ? null : RULES_OF[x.kind].map((k) => <Btn key={k} disabled={x.rules.length >= 500} onClick={() => set({ rules: [...x.rules, newRule(k)] })}>{t('pa_rule_add', { kind: t(`pa_rule.${k}`) })}</Btn>)}
        <ConditionFields call={call} quay={quay} sources={sources} x={x} onChange={set} t={t} />
        <label>{t('la_priority')}<input value={x.priority} maxLength={7} onChange={(e) => set({ priority: e.target.value })} /></label>
        {say ? <p role="alert">{say}</p> : null}
      </form>
    </Sheet>
  );
}
