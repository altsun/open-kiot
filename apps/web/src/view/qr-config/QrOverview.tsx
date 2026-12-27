// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — VIEW bảng tổng hợp cấu hình QR của mọi cửa hàng: thẻ số liệu lọc nhanh, tìm, xem ảnh lớn, đọc trọn ghi chú, chép số tài khoản, đồng ý / yêu cầu gửi lại, xuất Excel. ADAPT open-pos includes/admin-views/qr-config-overview.php.
import { useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useOverview, useQrImage } from '../../controller/qr-config/useQrConfig';
import { FILTERS, inFilter, progress, searchShops, statusOf, TONE, type Filter, type QrConfig, type QrSetupApi, type QrShop, type Which } from '../../model/qr-config/api';
import { qrWorkbook } from '../../model/qr-config/excel';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { Failed } from './QrConfigPage';

interface P { api: QrSetupApi; t: ShellT; f: Fmt }
type Open = { c: QrConfig; which: Which } | { c: QrConfig; note: true };

export function QrOverview({ api, t, f }: P) {
  const x = useOverview(api), [filter, setFilter] = useState<Filter>('all'), [q, setQ] = useState(''), [open, setOpen] = useState<Open | null>(null);
  const shown = useMemo(() => searchShops(x.shops ?? [], filter, q), [x.shops, filter, q]);
  if (x.error) return <Failed error={x.error} title={t('qc_all_failed')} retry={x.refresh} t={t} f={f} />;
  if (!x.shops) return <State kind="loading" />;
  const shops = x.shops, done = progress(shops);
  const excel = () => {
    const now = new Date(), stamp = now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
    saveFile({ filename: `QR-cua-hang_${stamp}.xls`, content_type: 'application/vnd.ms-excel; charset=utf-8', content: qrWorkbook(shops, (s) => dateTime(s, f), dateTime(now, f)) });
  };
  return (
    <>
      <div className="qc-stats" role="group" aria-label={t('qc_filter')}>{FILTERS.map((k) => <button key={k} type="button" aria-pressed={k === filter} data-testid={`qc-n-${k}`} onClick={() => setFilter(k)}><b>{shops.filter((s) => inFilter(s, k)).length}</b><span>{t(`qc_g.${k}`)}</span></button>)}</div>
      <label className="qc-progress">{t('qc_progress', { n: done })}<progress max={100} value={done} /></label>
      <div className="ks-filters">
        <label className="bz-field">{t('qc_find')}<input type="search" autoComplete="off" value={q} placeholder={t('qc_find_ph')} onChange={(e) => setQ(e.target.value)} /></label>
        <Btn disabled={x.busy} onClick={x.refresh}>{t('o_refresh')}</Btn><Btn disabled={!shops.length} onClick={excel}>{t('qc_excel')}</Btn><span data-testid="qc-count">{t('qc_count', { n: shown.length })}</span>
      </div>
      {shown.length === 0 ? <State kind="empty" title={t('qc_nothing')} /> : (
        <div className="qc-table"><table><thead><tr>{(['branch', 'images', 'bill', 'account', 'sender', 'note', 'review'] as const).map((k) => <th key={k} scope="col">{t(`qc_c.${k}`)}</th>)}</tr></thead>
          <tbody>{shown.map((s) => <Row key={`${s.branch}:${s.config?.submit_count ?? 0}`} s={s} onOpen={setOpen} onReview={x.review} api={api} t={t} f={f} />)}</tbody></table></div>)}
      {open ? 'note' in open ? <Sheet open title={t('qc_note_of', { shop: open.c.branch })} onClose={() => setOpen(null)}><p className="qc-note">{open.c.shop_note}</p></Sheet>
        : <Sheet open title={`${t(`qc_label.${open.which}`)} · ${open.c.branch}`} onClose={() => setOpen(null)}><Photo api={api} c={open.c} which={open.which} t={t} /></Sheet> : null}
    </>
  );
}

function Photo({ api, c, which, t }: { api: QrSetupApi; c: QrConfig; which: Which; t: ShellT }) {
  const got = useQrImage(api, c.id, which, c.submit_count);
  return !got ? <State kind="loading" /> : 'error' in got ? <p role="alert">{t('qc_image_failed')}</p> : <img className="qc-photo" src={got.data} alt={`${t(`qc_label.${which}`)} ${c.branch}`} />;
}

function Row({ s, onOpen, onReview, t, f }: P & { s: QrShop; onOpen: (o: Open) => void; onReview: (c: QrConfig, status: 'approved' | 'rejected', note: string) => Promise<void> }) {
  const c = s.config, status = statusOf(c), [note, setNote] = useState(c?.admin_note ?? ''), [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const review = async (to: 'approved' | 'rejected') => {
    if (to === 'rejected' && !note.trim()) { setBad(t('qc_note_required')); return; }
    setBusy(true); setBad(null);
    try { await onReview(c!, to, note.trim()); } catch (e) { setBad(cashierError(e, [], t, f).title); } finally { setBusy(false); }
  };
  const copy = () => { void navigator.clipboard?.writeText(c!.account_number).then(() => { setCopied(true); setTimeout(() => setCopied(false), 900); }, () => setCopied(false)); };
  const image = (which: Which, has: boolean) => (has ? <Btn size="sm" onClick={() => onOpen({ c: c!, which })}>{t(`qc_view.${which}`)}</Btn> : <Badge tone="danger">{t(`qc_no.${which}`)}</Badge>);
  return (
    <tr data-branch={s.branch}>
      <th scope="row">{s.branch}<small>{s.counters.join(', ')}</small><Badge tone={TONE[status]}>{t(`qc_s.${status}`)}</Badge></th>
      {c ? <>
        <td><span className="ks-chips">{image('qr_image', c.has_qr)}{image('bill_image', c.has_bill)}</span></td>
        <td>{c.bill_shop_name}<small>{[c.bill_address, c.bill_phone].filter(Boolean).join(' · ')}</small></td>
        <td>{c.bank_name}{c.account_number ? <button type="button" className="qc-copy" title={t('qc_copy')} onClick={copy}>{copied ? t('qc_copied') : c.account_number}</button> : null}<small>{c.account_holder}</small></td>
        <td>{c.submitter_name}<small>{[c.submitter_role, c.contact_phone].filter(Boolean).join(' · ')}</small><small>{t('qc_sent_at', { when: dateTime(c.submitted_at, f), n: c.submit_count })}</small></td>
        <td>{c.shop_note ? <button type="button" className="qc-clip" title={t('qc_read')} onClick={() => onOpen({ c, note: true })}>{c.shop_note}</button> : null}</td>
        <td><textarea rows={2} maxLength={1000} aria-label={t('qc_admin_note_of', { shop: s.branch })} value={note} onChange={(e) => setNote(e.target.value)} />
          <span className="ks-chips"><Btn size="sm" tone="primary" busy={busy} disabled={!c.has_qr || !c.has_bill} aria-pressed={c.status === 'approved'} onClick={() => void review('approved')}>{t('qc_approve')}</Btn><Btn size="sm" busy={busy} aria-pressed={c.status === 'rejected'} onClick={() => void review('rejected')}>{t('qc_reject')}</Btn></span>
          {c.reviewed_by_name ? <small>{c.reviewed_by_name}</small> : null}{bad ? <small className="bz-err" role="alert">{bad}</small> : null}</td>
      </> : <td colSpan={6}>{t('qc_never')}</td>}
    </tr>
  );
}
