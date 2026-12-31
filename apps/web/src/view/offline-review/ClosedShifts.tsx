// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-31 10:31 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — VIEW ca đã chốt và biên bản của ca kèm phần tiền về sau: đơn gửi bù sau khi chốt, đơn lập khi quầy chưa mở ca mới. Dùng ở màn duyệt (mọi quầy trong phạm vi) và ở màn Ca bán (quầy đang chọn).
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import type { ClosedReport, ClosedShift, Count, LatePart, ReviewApi } from '../../model/offline-review/api';
import { cashierError } from '../../model/sale/errors';
import { abs, showMoney, sign, type Fmt } from '../../model/sale/money';
import { Summary } from '../shift/ShiftPanel';
import './offline-review.css';
import { PageHead } from '../shell/PageHead';

interface Props { api: ReviewApi; /** null = mọi quầy trong phạm vi. */ quay: string | null; t: ShellT; f: Fmt }

export function ClosedShifts({ api, quay, t, f }: Props) {
  const [late, setLate] = useState(quay === null), [walk, setWalk] = useState<(string | null)[]>([null]), [turn, setTurn] = useState(0), [open, setOpen] = useState<ClosedShift | null>(null);
  const cursor = walk[walk.length - 1] ?? null, { got, busy } = useLoaded(JSON.stringify([quay, late, cursor, turn]), () => api.closed(quay, late, cursor));
  const e = got && 'error' in got ? cashierError(got.error, [], t, f) : null, data = got && 'data' in got ? got.data : null, next = data?.next_cursor ?? null;
  const part = (c: Count) => (c.count ? <><b>{showMoney(c.total, f)}</b><small>{t('om_n', { n: c.count })}</small></> : '—');
  const cells = (x: ClosedShift): [string, ReactNode, boolean?][] => [
    ['counter', <>{x.quay}<small>{x.branch || t('om_no_branch')}</small></>], ['opened', dateTime(x.opened_at, f)], ['closed', <>{dateTime(x.closed_at, f)}<small>{x.closed_by_name}</small></>],
    ['diff', sign(x.difference) === 0 ? t('om_match') : t(sign(x.difference) < 0 ? 'om_short' : 'om_over', { amount: showMoney(abs(x.difference), f) }), true],
    ['told', x.offline_pending ? part(x.offline_pending) : '—', true], ['late', part(x.late_offline), true], ['after', part(x.after_close), true]];
  const COLS = ['counter', 'opened', 'closed', 'diff', 'told', 'late', 'after'] as const;
  return (
    <>
      <p className="om-lead"><span>{t('om_shift_lead')}</span></p>
      <PageHead title={t(quay === null ? 'om_title' : 'om_tab_shifts')}><Btn disabled={busy} onClick={() => setTurn((n) => n + 1)}>{t('om_refresh')}</Btn></PageHead>
      <div className="ks-filters"><label className="om-check"><input type="checkbox" checked={late} onChange={(ev) => { setLate(ev.target.checked); setWalk([null]); }} /> {t('om_only_late')}</label></div>
      {e ? <State kind="error" error={{ message: t('om_shift_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} /> : !data ? <State kind="loading" title={t('om_shift_loading')} />
        : data.items.length === 0 ? <State kind="empty" title={t(late ? 'om_shift_none_late' : 'om_shift_none')} /> : (
          <div className="om-wrap"><table className="om-table" data-testid="om-shifts">
            <thead><tr>{COLS.map((k, i) => <th key={k} data-num={i > 2 || undefined}>{t(`om_s.${k}`)}</th>)}<th><span className="om-hide">{t('om_open')}</span></th></tr></thead>
            <tbody>{data.items.map((x) => <tr key={x.ca_id} data-ca={x.ca_id}>{cells(x).map(([k, v, num]) => <td key={k} data-label={t(`om_s.${k}`)} data-num={num}><div>{v}</div></td>)}
              <td className="om-act"><Btn size="sm" aria-label={t('om_shift_open', { quay: x.quay, at: dateTime(x.closed_at, f) })} onClick={() => setOpen(x)}>{t('om_open')}</Btn></td></tr>)}</tbody>
          </table></div>
        )}
      {walk.length > 1 || next ? <nav className="om-pages" aria-label={t('om_pages')}><Btn size="sm" disabled={busy || walk.length === 1} onClick={() => setWalk(walk.slice(0, -1))}>{t('om_prev')}</Btn><span>{t('om_page', { n: walk.length })}</span><Btn size="sm" disabled={busy || !next} onClick={() => next && setWalk([...walk, next])}>{t('om_next')}</Btn></nav> : null}
      {open ? <ReportSheet api={api} x={open} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </>
  );
}

function ReportSheet({ api, x, onClose, t, f }: { api: ReviewApi; x: ClosedShift; onClose: () => void; t: ShellT; f: Fmt }) {
  const [turn, setTurn] = useState(0), { got } = useLoaded<ClosedReport>(`${x.ca_id}:${turn}`, () => api.report(x.ca_id)), e = got && 'error' in got ? cashierError(got.error, [], t, f) : null;
  return (
    <Sheet open title={t('om_report', { quay: x.quay })} onClose={onClose} footer={<Btn onClick={onClose}>{t('om_close')}</Btn>}>
      {e ? <State kind="error" error={{ message: t('om_shift_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} /> : !got || !('data' in got) ? <State kind="loading" title={t('om_shift_loading')} /> : <Body r={got.data} t={t} f={f} />}
    </Sheet>
  );
}

function Body({ r, t, f }: { r: ClosedReport; t: ShellT; f: Fmt }) {
  const told = r.offline_pending, s = sign(r.difference);
  return (
    <div className="ks-shift om-sheet" data-testid="om-report">
      <p>{t('shift_closed', { time: dateTime(r.closed_at, f) })} <b>{s === 0 ? t('om_match') : t(s < 0 ? 'om_short' : 'om_over', { amount: showMoney(abs(r.difference), f) })}</b>{r.closed_by_name ? ` · ${r.closed_by_name}` : ''}{r.note ? ` · ${r.note}` : ''}</p>
      <Summary s={r} who={null} t={t} f={f} />
      <h4>{t('om_outside')}</h4>
      <p>{told ? t('om_told', { n: told.count, total: showMoney(told.total, f), reason: told.reason }) : t('om_told_none')}</p>
      <Part id="late" title={t('om_s.late')} hint={t('om_late_hint')} p={r.late_offline} t={t} f={f} />
      <Part id="after" title={t('om_s.after')} hint={t('om_after_hint')} p={r.after_close} t={t} f={f} />
    </div>
  );
}

function Part({ id, title, hint, p, t, f }: { id: string; title: string; hint: string; p: LatePart; t: ShellT; f: Fmt }) {
  return (
    <section data-testid={`om-${id}`}>
      <ul className="ks-by-method"><li><b>{title}</b><b>{p.count ? `${t('om_n', { n: p.count })} · ${showMoney(p.total, f)}` : t('om_n', { n: 0 })}</b></li>
        {p.by_payment.map((m) => <li key={m.method}><span>{t(`method.${m.method}`)}</span><b>{showMoney(m.amount, f)}</b></li>)}</ul>
      {p.count ? <small>{hint}</small> : null}
    </section>
  );
}
