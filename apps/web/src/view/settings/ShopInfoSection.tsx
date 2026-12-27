// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:32 PM Johnny Chu - Chu Hoàng Anh] P5-TC — VIEW mục Thông tin cửa hàng: ô chung và ô riêng từng chi nhánh, xem trước đầu phiếu. ADAPT open-pos@104b3075:react/src/features/backoffice/SettingsPage.tsx.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { shopInfo } from '../../controller/print/shop-info';
import { useLoaded } from '../../controller/useLoaded';
import { billShop, shopInfoApi, shopProblem, SHOP_FIELDS, SHOP_MAX, type ShopForm, type ShopInfo } from '../../model/print/shop';
import { cashierError } from '../../model/sale/errors';
import type { SectionProps } from './SettingsPage';

const ALL = '*';
const formOf = (d: ShopInfo, branch: string): ShopForm => { const r = d.branches.find((b) => b.branch === branch) ?? d.shop; return Object.fromEntries(SHOP_FIELDS.map((k) => [k, r[k]])) as ShopForm; };

export function ShopInfoSection(p: SectionProps) {
  const { call, t, f } = p, api = useMemo(() => shopInfoApi(call), [call]), [turn, setTurn] = useState(0), [saved, setSaved] = useState<ShopInfo | null>(null), [branch, setBranch] = useState(ALL), [done, setDone] = useState(false);
  const { got } = useLoaded<ShopInfo>(`cua-hang:${turn}`, api.get);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const d = saved ?? got.data;
  return (
    <section aria-label={t('si_title')}>
      <p>{t('si_intro')}</p>
      <label>{t('si_scope')} <select value={branch} onChange={(e) => { setBranch(e.target.value); setDone(false); }}>
        <option value={ALL}>{t('si_all')}</option>{d.branches.map((b) => <option key={b.branch} value={b.branch}>{b.branch || t('dc_no_branch')}</option>)}
      </select></label>
      <Editor key={`${branch}|${JSON.stringify(formOf(d, branch))}`} {...p} d={d} branch={branch} done={done} edit={() => setDone(false)}
        save={async (v) => { const next = await api.save(branch, v); shopInfo.set(next); setSaved(next); setDone(true); }} />
      {p.canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
    </section>
  );
}

function Editor({ d, branch, done, edit, save, canEdit, t, f }: SectionProps & { d: ShopInfo; branch: string; done: boolean; edit: () => void; save: (v: ShopForm) => Promise<void> }) {
  const start = formOf(d, branch), [v, setV] = useState(start), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const bad = shopProblem(v), dirty = SHOP_FIELDS.some((k) => v[k].trim() !== start[k]);
  const merged = Object.fromEntries(SHOP_FIELDS.map((k) => [k, v[k].trim() || (branch === ALL ? '' : d.shop[k])])) as ShopForm, view = billShop({ shop: merged, branches: [], counters: [] }, undefined, t('si_registered'));
  const submit = async () => {
    if (busy || bad || !dirty) return;
    setBusy(true); setError('');
    try { await save(Object.fromEntries(SHOP_FIELDS.map((k) => [k, v[k].trim()])) as ShopForm); } catch (e) { const x = cashierError(e, [], t, f); setError([x.title, x.hint].filter(Boolean).join('. ')); } finally { setBusy(false); }
  };
  return (
    <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {SHOP_FIELDS.map((k) => (
        <label key={k}>{t(`si_f.${k}`)}<input value={v[k]} maxLength={SHOP_MAX[k]} autoComplete="off" readOnly={!canEdit} aria-invalid={bad === k || undefined}
          placeholder={branch === ALL ? t(`si_eg.${k}`) : d.shop[k] || t('si_inherit')} onChange={(e) => { setV({ ...v, [k]: e.target.value }); edit(); }} /></label>
      ))}
      {bad ? <p role="alert">{t('si_bad_logo')}</p> : null}
      <div role="group" aria-label={t('si_preview')} style={{ textAlign: 'center', border: '1px dashed var(--border)', padding: 'var(--space-3)' }}>
        <b>{view.store}</b>{view.shop?.lines.map((l) => <div key={l}>{l}</div>)}
      </div>
      {done && !dirty ? <p role="status">{t('si_saved')}</p> : null}{error ? <p role="alert">{error}</p> : null}
      {canEdit ? <Btn type="submit" tone="primary" disabled={busy || !dirty || bad !== null}>{t('dc_save')}</Btn> : null}
    </form>
  );
}
