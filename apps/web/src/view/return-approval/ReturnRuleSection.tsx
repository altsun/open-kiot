// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:26 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — VIEW mục Nhận trả hàng ở Thiết lập: mỗi chi nhánh một dòng mã số thuế, kho hàng trả lại, hạn trả riêng, nhận đơn cửa hàng khác.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { approvalApi, daysOf, formOf, type BranchRule, type RuleForm } from '../../model/return-approval/api';
import { cashierError } from '../../model/sale/errors';
import type { SectionProps } from '../settings/SettingsPage';
import { AskSheet } from '../stock/AskSheet';

export function ReturnRuleSection({ call, scope, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => approvalApi(call), [call]), [turn, setTurn] = useState(0), [ask, setAsk] = useState<{ branch: string; form: RuleForm } | null>(null);
  const { got } = useLoaded(`nhan-tra:${turn}`, () => api.rules());
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const nameOf = (b: string) => b || t('ra_common');
  return (
    <section aria-label={t('rr_title')}>
      <p>{t('rr_intro')}</p>
      <div className="ks-lines"><table><thead><tr><th>{t('dc_branch')}</th><th>{t('rr_tax')}</th><th>{t('rr_kho')}</th><th>{t('rr_days')}</th><th>{t('rr_other')}</th>{canEdit ? <th /> : null}</tr></thead>
        <tbody>{got.data.items.map((x) => <Row key={`${x.branch}|${x.changed_at}`} x={x} name={nameOf(x.branch)} common={got.data.default_days} canEdit={canEdit} onSave={(form) => setAsk({ branch: x.branch, form })} t={t} />)}</tbody></table></div>
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {ask ? <AskSheet scope={scope} ask={{ slot: `nhan-tra:${ask.branch}`, title: t('rr_save'), yes: t('rr_save'), text: t('rr_ask', { branch: nameOf(ask.branch) }), reason: t('rr_reason'), min: 3, data: ask.form, run: (key, reason, data) => api.setRule(ask.branch, data as RuleForm, reason, key) }}
        onDone={() => { setAsk(null); setTurn((n) => n + 1); }} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </section>
  );
}

function Row({ x, name, common, canEdit, onSave, t }: { x: BranchRule; name: string; common: number; canEdit: boolean; onSave: (f: RuleForm) => void; t: SectionProps['t'] }) {
  const [form, setForm] = useState(() => formOf(x)), set = (p: Partial<RuleForm>) => setForm((v) => ({ ...v, ...p }));
  const bad = daysOf(form.days) === undefined, same = JSON.stringify(form) === JSON.stringify(formOf(x));
  return (
    <tr>
      <td>{name}{x.by ? <small title={x.reason}>{x.by}</small> : null}</td>
      <td><input inputMode="numeric" maxLength={20} size={15} aria-label={t('rr_tax_of', { branch: name })} disabled={!canEdit} value={form.tax_code} onChange={(e) => set({ tax_code: e.target.value })} /></td>
      <td><input maxLength={20} size={12} aria-label={t('rr_kho_of', { branch: name })} disabled={!canEdit} value={form.bad_kho} onChange={(e) => set({ bad_kho: e.target.value })} /></td>
      <td><input inputMode="numeric" maxLength={3} size={8} aria-label={t('rr_days_of', { branch: name })} aria-invalid={bad} placeholder={t('rr_days_common', { n: common })} disabled={!canEdit} value={form.days} onChange={(e) => set({ days: e.target.value })} />{bad ? <small role="alert">{t('rr_days_bad')}</small> : null}</td>
      <td><input type="checkbox" aria-label={t('rr_other_of', { branch: name })} disabled={!canEdit} checked={form.accept_other} onChange={(e) => set({ accept_other: e.target.checked })} /></td>
      {canEdit ? <td><Btn size="sm" tone="primary" disabled={same || bad} onClick={() => onSave(form)}>{t('rr_save')}</Btn></td> : null}
    </tr>
  );
}
