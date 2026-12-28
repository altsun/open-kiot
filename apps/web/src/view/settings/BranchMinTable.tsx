// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:04 PM Johnny Chu - Chu Hoàng Anh] L1-TOI-THIEU — VIEW mức tối thiểu riêng của từng chi nhánh, dưới ô mức chung.
import { useMemo, useState } from 'react';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { showMoney } from '../../model/sale/money';
import { minTotalApi, readMin, type BranchMin } from '../../model/settings/min-total';
import type { SectionProps } from './SettingsPage';

export function BranchMinTable({ call, canEdit, t, f }: Pick<SectionProps, 'call' | 'canEdit' | 't' | 'f'>) {
  const api = useMemo(() => minTotalApi(call), [call]), [turn, setTurn] = useState(0), { got } = useLoaded<BranchMin[]>(`toi-thieu-chi-nhanh:${turn}`, api.branches);
  const [edit, setEdit] = useState<BranchMin | null>(null);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  return (
    <>
      <h4>{t('mt_branches')}</h4>
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('dc_branch')}</th><th className="ks-num">{t('mt_label')}</th><th /></tr></thead>
          <tbody>{got.data.map((x) => (
            <tr key={x.branch}>
              <td>{x.branch || t('dc_no_branch')}</td>
              <td className="ks-num">{x.min_total === null ? <Badge>{t('mt_common')}</Badge> : showMoney(String(x.min_total), f)}</td>
              <td>{canEdit ? <Btn size="sm" onClick={() => setEdit(x)}>{t('dc_edit')}</Btn> : null}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit ? <EditSheet now={edit} save={(n) => api.saveBranch(edit.branch, n)} onDone={() => { setEdit(null); setTurn((n) => n + 1); }} onClose={() => setEdit(null)} t={t} f={f} /> : null}
    </>
  );
}

function EditSheet({ now, save, onDone, onClose, t, f }: { now: BranchMin; save: (n: number | null) => Promise<unknown>; onDone: () => void; onClose: () => void } & Pick<SectionProps, 't' | 'f'>) {
  const [text, setText] = useState(() => (now.min_total === null ? '' : showMoney(String(now.min_total), f))), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const empty = text.trim() === '', min = empty ? null : readMin(text), bad = !empty && min === null;
  const submit = async () => {
    if (bad || busy) return;
    setBusy(true); setError(null);
    try { await save(min); onDone(); } catch (e) { setError(cashierError(e, [], t, f).title); setBusy(false); }
  };
  return (
    <Sheet open title={t('mt_branch_title', { branch: now.branch || t('dc_no_branch') })} onClose={onClose} busy={busy} error={error} footer={<><Btn onClick={onClose} disabled={busy}>{t('cancel')}</Btn><Btn type="submit" form="mt-branch" tone="primary" disabled={bad || busy}>{t('dc_save')}</Btn></>}>
      <form id="mt-branch" className="ks-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label>{t('mt_branch_label')}<input autoFocus value={text} inputMode="numeric" autoComplete="off" aria-invalid={bad || undefined} onChange={(e) => setText(e.target.value)} /></label>
        <small>{t('mt_branch_hint')}</small>
      </form>
    </Sheet>
  );
}
