// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW màn Đăng ký max hàng có sẵn / hàng mới: danh sách phiếu, tab tạo hoặc sửa nháp, tab chi tiết. ADAPT open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx; Kiot không có bảng website cũ nên không có tab Phiếu cũ.
import { useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import { useMaxList } from '../../controller/stock/useMax';
import { useLeaveGuard } from '../../controller/stock/useUnsaved';
import { cashierError } from '../../model/sale/errors';
import { listSheet } from '../../model/stock/max';
import type { MaxKind, MaxStatus } from '../../model/stock/max-api';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { MaxDetail } from './MaxDetail';
import { MaxForm } from './MaxForm';
import { Empty, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

const SAID = { send: 'mx_sent', cancel: 'mx_cancelled', approve: 'mx_r_done', drop: 'mx_r_dropped', link: 'mx_r_linked' } as const;
type Pane = 'list' | 'edit' | 'detail';
const STATUS: readonly MaxStatus[] = ['draft', 'submitted', 'approved', 'cancelled'];
export function MaxTab({ v, t, f, kind }: TabProps & { kind: MaxKind }) {
  const k = useMaxList(v, kind), [pane, setPane] = useState<Pane>('list'), [open, setOpen] = useState<string | null>(null);
  /** Phiếu đang soạn; `of` null = phiếu mới. */
  const [form, setForm] = useState<{ of: string | null; no: string; n: number } | null>(null);
  const [dirty, setDirty] = useState(false), [said, setSaid] = useState(''), [ask, setAsk] = useState<(() => void) | null>(null);
  const canMake = Boolean(v.who?.permissions?.includes('kiot:ton-max-lap'));
  useLeaveGuard(dirty, (go) => setAsk(() => go));
  const show = (ref: string) => { setOpen(ref); setPane('detail'); };
  const start = (of: string | null, no = '') => { const go = () => { setSaid(''); setDirty(false); setForm((x) => ({ of, no, n: (x?.n ?? 0) + 1 })); setPane('edit'); }; if (form?.of === of) setPane('edit'); else if (dirty) setAsk(() => go); else go(); };
  const shut = () => { setForm(null); setDirty(false); setPane('list'); };
  const tab = (x: Pane, label: string) => <Btn aria-pressed={pane === x} onClick={() => setPane(x)}>{label}</Btn>;
  return (
    <>
      <PageHead title={t(`st_tab_${kind === 'existing' ? 'max' : 'max-moi'}`)}>
        {canMake && !form ? <Btn tone="primary" onClick={() => start(null)}>{t('mx_make')}</Btn> : null}
      </PageHead>
      <div className="ks-filters">
        {form ? null : <BranchSelect v={v} t={t} />}
        <div className="ks-chips" role="group" aria-label={t(`st_tab_${kind === 'existing' ? 'max' : 'max-moi'}`)}>
          {tab('list', t('mx_list'))}{form ? tab('edit', form.of ? t('mx_edit_of', { no: form.no }) : t('mx_make')) : null}{open ? tab('detail', t('mx_detail')) : null}
        </div>
      </div>
      {said ? <p className="st-note" role="status">{said}</p> : null}
      {pane === 'list' ? <List k={k} kind={kind} onOpen={(ref) => { setSaid(''); show(ref); }} t={t} f={f} /> : null}
      {form ? <div className="st-pane" hidden={pane !== 'edit'}><MaxForm key={form.n} v={v} kind={kind} of={form.of} onDirty={setDirty} onDone={(ref, sent) => { setSaid(t(sent ? 'mx_sent' : 'mx_saved')); setForm(null); setDirty(false); k.r.again(); show(ref); }} onClose={() => { if (dirty) setAsk(() => shut); else shut(); }} t={t} f={f} /></div> : null}
      {open && pane === 'detail' ? <MaxDetail key={open} v={v} of={open} onEdit={(d) => start(d.doc_ref, d.doc_no)} editing={form?.of === open} onDone={(act) => { setSaid(t(SAID[act])); k.r.again(); }} t={t} f={f} /> : null}
      {ask ? <Confirm open title={t('mx_leave')} consequence={t('mx_leave_text')} confirmLabel={t('mx_leave_yes')} onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); ask(); }} /> : null}
    </>
  );
}

function List({ k, kind, onOpen, t, f }: { k: ReturnType<typeof useMaxList>; kind: MaxKind; onOpen: (ref: string) => void } & Pick<TabProps, 't' | 'f'>) {
  const [bad, setBad] = useState(''), [busy, setBusy] = useState(false), d = k.r.data, when = (x: string) => dateTime(x, f);
  const excel = async () => {
    setBusy(true); setBad('');
    try { const rows = await k.all(); if (rows.length === 0) setBad(t('ck_nothing_out')); else saveFile(sheetFile(`dang-ky-max-${kind === 'existing' ? 'hang-co-san' : 'hang-moi'}-${fileStamp()}`, listSheet(rows, when, t)), 'stock_max_export'); } catch (e) { setBad(cashierError(e, [], t, f).title); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="ks-filters">
        <label className="bz-field">{t('mx_find')}<input type="search" maxLength={100} placeholder={t('mx_find_ph')} value={k.text} onChange={(e) => k.setText(e.target.value)} /></label>
        <label className="bz-field">{t('ct_status')}<select value={k.status} onChange={(e) => k.setStatus(e.target.value as '' | MaxStatus)}><option value="">{t('mx_s_all')}</option>{STATUS.map((s) => <option key={s} value={s}>{t(`mx_s_${s}`)}</option>)}</select></label>
        <span className="ks-gap" />
        <Btn disabled={k.r.busy} onClick={k.r.again}>{t(k.r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn disabled={!d || busy} onClick={() => void excel()}>{t('fund_excel')}</Btn>
      </div>
      {bad ? <p className="ks-warn" role="alert">{bad}</p> : null}
      {!d ? <Waiting error={k.r.error} title="mx_failed" retry={k.r.again} t={t} f={f} /> : (
        <>
          <Stale error={k.r.error} t={t} f={f} />
          <div className="st-table"><table aria-label={t('mx_list')}>
            <thead><tr><th>{t('mx_ticket')}</th><th>{t('ct_status')}</th><th>{t('mx_by')}</th><th>{t('mx_time')}</th><th /></tr></thead>
            <tbody>
              {d.items.length === 0 ? <Empty span={5}>{t('mx_none')}</Empty> : null}
              {d.items.map((r) => (
                <tr key={r.doc_ref}>
                  <td><b>{r.title || r.doc_no}</b><br /><small>{r.doc_no} · {t(`mx_k_${r.kind}`)} · {t('mx_n_lines', { n: r.line_count })}{r.unlinked ? ` · ${t('mx_n_wait', { n: r.unlinked })}` : ''}</small></td>
                  <td>{r.status_label}</td><td>{r.created_by_name}</td><td><small>{t('mx_made_at', { at: when(r.created_at) })}<br />{t('mx_updated_at', { at: when(r.updated_at) })}</small></td>
                  <td className="st-acts"><Btn size="sm" aria-label={t('mx_open_of', { no: r.doc_no })} onClick={() => onOpen(r.doc_ref)}>{t('mx_open')}</Btn></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {d.pages < 2 ? null : <nav className="st-pages" aria-label={t('st_paging')}><span>{t('mx_page', { page: d.page, pages: d.pages })}</span><Btn size="sm" disabled={d.page <= 1} onClick={() => k.setPage(d.page - 1)}>{t('st_prev')}</Btn><Btn size="sm" disabled={d.page >= d.pages} onClick={() => k.setPage(d.page + 1)}>{t('st_next')}</Btn></nav>}
        </>
      )}
    </>
  );
}
