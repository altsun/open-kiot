// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — VIEW mục Nguồn bán ở Thiết lập: danh sách, thêm, sửa tên / loại / thứ tự, ngừng dùng, dùng lại. Quyền do máy chủ xét (kiot:cau-hinh-sua).
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { shopSourcesApi, turned, type ShopSource } from '../../model/settings/sale-sources';
import type { SectionProps } from '../settings/SettingsPage';
import { SaleSourceSheet } from './SaleSourceSheet';

export function SaleSourceSection({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => shopSourcesApi(call), [call]), [turn, setTurn] = useState(0), [open, setOpen] = useState<{ row: ShopSource | null } | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false);
  const { got } = useLoaded<ShopSource[]>(`nguon-ban-${turn}`, () => api.list()), reread = () => setTurn((n) => n + 1);
  const flip = async (s: ShopSource) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await api.save(turned(s), false); setNote({ ok: true, text: t(s.active ? 'nb_stopped' : 'nb_resumed', { name: s.name }) }); } catch (e) { setNote({ ok: false, text: cashierError(e, [], t, f).title }); } finally { setBusy(false); reread(); }
  };
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={reread}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t('nb_title')}>
      <p>{t('nb_intro')}</p>
      {canEdit ? <p><Btn tone="primary" onClick={() => { setNote(null); setOpen({ row: null }); }}>{t('nb_new')}</Btn></p> : <p><small>{t('st_read_only')}</small></p>}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {!got ? <State kind="loading" /> : (
        <div className="ks-lines"><table aria-label={t('nb_title')}><thead><tr><th>{t('nb_order')}</th><th>{t('nb_name')}</th><th>{t('nb_code')}</th><th>{t('nb_kind')}</th><th>{t('nb_state')}</th><th /></tr></thead>
          <tbody>{got.data.map((s) => (
            <tr key={s.code}><td>{s.sort_order}</td><td><b>{s.name}</b>{s.used ? <><br /><small>{t('nb_used')}</small></> : null}</td><td>{s.code}</td><td>{t(`nb_kind.${s.kind}`)}</td><td>{t(s.active ? 'nb_on' : 'nb_off')}</td>
              <td>{canEdit ? <><Btn size="sm" aria-label={t('nb_edit', { name: s.name })} onClick={() => { setNote(null); setOpen({ row: s }); }}>{t('nb_edit_short')}</Btn>{' '}
                <Btn size="sm" disabled={busy} aria-label={t(s.active ? 'nb_stop_of' : 'nb_resume_of', { name: s.name })} onClick={() => void flip(s)}>{t(s.active ? 'nb_stop' : 'nb_resume')}</Btn></> : null}</td></tr>
          ))}</tbody></table></div>
      )}
      {open ? <SaleSourceSheet api={api} row={open.row} onSaved={(name) => { setOpen(null); setNote({ ok: true, text: t('nb_saved', { name }) }); reread(); }} onClose={() => { setOpen(null); reread(); }} t={t} f={f} /> : null}
    </section>
  );
}
