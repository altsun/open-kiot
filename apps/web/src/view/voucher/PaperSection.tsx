// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — VIEW mục Voucher giấy ở Thiết lập: khai loại, sửa, ngừng nhận / nhận lại. Quyền do máy chủ xét (kiot:cau-hinh-sua).
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { showMoney } from '../../model/sale/money';
import { paperAdminApi, paperBody, paperForm, type PaperType } from '../../model/voucher/paper-admin';
import type { SectionProps } from '../settings/SettingsPage';
import { PaperSheet } from './PaperSheet';

export function PaperSection({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => paperAdminApi(call), [call]), [turn, setTurn] = useState(0), [open, setOpen] = useState<{ row: PaperType | null } | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false);
  const { got } = useLoaded<PaperType[]>(`voucher-giay:${turn}`, api.list), reread = () => setTurn((n) => n + 1);
  const toggle = async (row: PaperType) => {
    const r = paperBody({ ...paperForm(row), dang_dung: !row.dang_dung });
    if ('bad' in r || busy) return;
    setBusy(true); setNote(null);
    try { const s = await api.save(r.body, row.id, newId()); setNote({ ok: true, text: t(s.dang_dung ? 'vg_resumed' : 'vg_stopped', { name: s.ten }) }); reread(); } catch (e) { setNote({ ok: false, text: cashierError(e, [], t, f).title }); } finally { setBusy(false); }
  };
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={reread}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t('vg_title')}>
      <p>{t('vg_intro')}</p>
      {canEdit ? <p><Btn tone="primary" onClick={() => { setNote(null); setOpen({ row: null }); }}>{t('vg_new')}</Btn></p> : null}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {!got ? <State kind="loading" /> : (
        <div className="ks-lines"><table aria-label={t('vg_title')}><thead><tr><th>{t('vg_code')}</th><th>{t('vg_name')}</th><th>{t('vg_value')}</th><th>{t('vg_method_short')}</th><th>{t('vg_branch_short')}</th><th>{t('vg_state')}</th><th /></tr></thead>
          <tbody>{got.data.length ? got.data.map((r) => (
            <tr key={r.id}><td><b>{r.ma}</b></td><td>{r.ten}</td><td>{showMoney(String(r.menh_gia), f)}</td><td>{r.hinh_thuc_kt || 'VOUCHER'}</td><td>{r.chi_nhanh || t('vg_all')}</td><td>{t(r.dang_dung ? 'vg_on' : 'vg_off')}</td>
              <td>{canEdit ? <><Btn size="sm" aria-label={t('vg_edit', { name: r.ten })} onClick={() => { setNote(null); setOpen({ row: r }); }}>{t('va_edit_short')}</Btn> <Btn size="sm" disabled={busy} aria-label={t(r.dang_dung ? 'vg_stop_of' : 'vg_resume_of', { name: r.ten })} onClick={() => void toggle(r)}>{t(r.dang_dung ? 'vg_stop' : 'vg_resume')}</Btn></> : null}</td></tr>
          )) : <tr><td colSpan={7}>{t('vg_none')}</td></tr>}</tbody></table></div>
      )}
      {open ? <PaperSheet api={api} row={open.row} onSaved={(r) => { setOpen(null); setNote({ ok: true, text: t('vg_saved', { name: r.ten }) }); reread(); }} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </section>
  );
}
