// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:22 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — VIEW mục Báo đơn vào Zalo ở Thiết lập: mỗi chi nhánh một nhóm nhận tin, để trống là tắt.
import { useMemo, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { groupBad, zaloBillApi, type ZaloBill, type ZaloBranch } from '../../model/settings/zalo-bill';
import type { SectionProps } from '../settings/SettingsPage';

export function ZaloBillSection({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => zaloBillApi(call), [call]), [turn, setTurn] = useState(0), [edit, setEdit] = useState<ZaloBranch | null>(null);
  const { got } = useLoaded<ZaloBill>(`bao-zalo:${turn}`, () => api.list()), again = () => setTurn((n) => n + 1);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={again}>{t('retry')}</Btn>} />; }
  const { link, items } = got.data;
  return (
    <section aria-label={t('zl_title')}>
      <p>{t('zl_intro')}</p>
      {link === 'live' ? null : <p role="note"><b>{t(link === 'none' ? 'zl_link.none' : 'zl_link.simulated')}</b></p>}
      <div className="ks-lines"><table aria-label={t('zl_title')}>
        <thead><tr><th>{t('dc_branch')}</th><th>{t('zl_group')}</th><th>{t('zl_last')}</th><th /></tr></thead>
        <tbody>{items.map((x) => (
          <tr key={x.branch}><td>{x.branch || t('dc_no_branch')}</td><td>{x.group || t('zl_off')}</td>
            <td>{x.last ? <><Badge tone={x.last.state === 'sent' ? 'success' : x.last.state === 'failed' || x.last.state === 'unknown' ? 'warning' : undefined}>{t(`zl_state.${x.last.state}`)}</Badge> {x.last.sale_no} · {dateTime(x.last.at, f)}{x.last.message ? <><br /><small>{x.last.message}</small></> : null}</> : '—'}</td>
            <td>{canEdit && (link !== 'none' || x.group) ? <Btn size="sm" aria-label={t('zl_edit', { branch: x.branch || t('dc_no_branch') })} onClick={() => setEdit(x)}>{t('dc_edit')}</Btn> : null}</td></tr>
        ))}</tbody>
      </table></div>
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {edit ? <Editor x={edit} save={async (g) => { await api.set(edit.branch, g); setEdit(null); again(); }} onClose={() => setEdit(null)} t={t} f={f} /> : null}
    </section>
  );
}

function Editor({ x, save, onClose, t, f }: { x: ZaloBranch; save: (group: string) => Promise<void>; onClose: () => void } & Pick<SectionProps, 't' | 'f'>) {
  const [v, setV] = useState(x.group), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), bad = groupBad(v), err = error ? cashierError(error, [], t, f) : null;
  const submit = async () => { if (bad || busy) return; setBusy(true); setError(null); try { await save(v); } catch (e) { setError(e); setBusy(false); } };
  return (
    <Sheet open title={t('zl_edit', { branch: x.branch || t('dc_no_branch') })} onClose={onClose} error={err ? [err.title, err.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={busy || bad} onClick={() => void submit()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form ks-return" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label>{t('zl_group')}<input value={v} maxLength={100} autoComplete="off" aria-invalid={bad || undefined} onChange={(e) => setV(e.target.value)} /></label>
        <p><small>{t('zl_hint')}</small></p><button type="submit" hidden />
      </form>
    </Sheet>
  );
}
