// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:42 PM Johnny Chu - Chu Hoàng Anh] P5-KG — VIEW mục Khung giờ bán: giờ mở và giờ đóng của từng chi nhánh.
import { useState } from 'react';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useSaleWindows } from '../../controller/settings/useSaleWindows';
import { cashierError } from '../../model/sale/errors';
import { windowProblem, type BranchWindow, type WindowForm } from '../../model/settings/sale-window';
import type { SectionProps } from './SettingsPage';

export function SaleWindowSection({ call, canEdit, t, f }: SectionProps) {
  const v = useSaleWindows(call), [edit, setEdit] = useState<BranchWindow | null>(null);
  if (!v.got) return <State kind="loading" />;
  if ('error' in v.got) { const e = cashierError(v.got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={v.reload}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t('sw_title')}>
      <p>{t('sw_intro')}</p>
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('dc_branch')}</th><th>{t('sw_f.open')}</th><th>{t('sw_f.close')}</th><th /><th /></tr></thead>
          <tbody>
            {v.got.data.map((x) => (
              <tr key={x.branch}>
                <td>{x.branch || t('dc_no_branch')}</td>
                {x.open === x.close ? <td colSpan={2}>{t('sw_all_day')}</td> : <><td>{x.open}</td><td>{x.close}</td></>}
                <td><Badge tone={x.custom ? 'info' : undefined}>{t(x.custom ? 'sw_custom' : 'sw_default')}</Badge></td>
                <td>{canEdit ? <Btn size="sm" onClick={() => setEdit(x)}>{t('dc_edit')}</Btn> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {edit ? <Editor x={edit} save={v.save} onClose={() => setEdit(null)} t={t} f={f} /> : null}
    </section>
  );
}

function Editor({ x, save, onClose, t, f }: { x: BranchWindow; save: (branch: string, v: WindowForm) => Promise<void>; onClose: () => void } & Pick<SectionProps, 't' | 'f'>) {
  const [v, setV] = useState<WindowForm>({ open: x.open, close: x.close }), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const bad = windowProblem(v), err = error ? cashierError(error, [], t, f) : null;
  const submit = async () => { if (bad || busy) return; setBusy(true); setError(null); try { await save(x.branch, v); onClose(); } catch (e) { setError(e); } finally { setBusy(false); } };
  const field = (k: 'open' | 'close') => <label>{t(`sw_f.${k}`)}<input value={v[k]} maxLength={5} placeholder="HH:MM" autoComplete="off" aria-invalid={bad === k || undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <Sheet open title={t('sw_edit_title', { branch: x.branch || t('dc_no_branch') })} onClose={onClose} error={err ? [err.title, err.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={busy || bad !== null} onClick={() => void submit()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form ks-return" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {field('open')}{field('close')}<p><small>{t('sw_hint')}</small></p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
