// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:07 PM Johnny Chu - Chu Hoàng Anh] P5-NK — VIEW mục Nhật ký hoạt động: lọc ngày và loại thao tác, số của chi nhánh, mục tiêu, phủ ca, khung giờ, từng ngày, các chi nhánh, nhật ký chi tiết. ADAPT open-pos@104b3075:react/src/features/backoffice/ActivityLogPage.tsx.
import { useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { boardView, loadActivity, type ActivityBranch, type ActivityFilter, type ActivityReport } from '../../model/activity/report';
import { cashierError } from '../../model/sale/errors';
import { ActivityDays, ActivityHours, Bar } from './ActivityCharts';
import type { SectionProps } from './SettingsPage';

export function ActivitySection({ call, quay, t, f }: SectionProps) {
  const [filter, setFilter] = useState<ActivityFilter>({}), [turn, setTurn] = useState(0), [all, setAll] = useState(false);
  const { got } = useLoaded<ActivityReport>(JSON.stringify([quay, filter, turn]), () => loadActivity(call, quay, filter));
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => { setFilter({}); setTurn((n) => n + 1); }}>{t('retry')}</Btn>} />; }
  const d = got.data, s = d.summary, g = d.goal, board = boardView(d.board, all), name = (b: string) => b || t('dc_no_branch');
  const branchRow = (r: ActivityBranch) => <tr key={r.branch} aria-current={r.mine || undefined}><td>{name(r.branch)} {r.mine ? <Badge tone="info">{t('ac_mine')}</Badge> : null}<Bar percent={board.pct(r.minutes)} /></td><td>{r.hours.toLocaleString(f.locale)}</td><td>{r.events.toLocaleString(f.locale)}</td></tr>;
  return (
    <section aria-label={t('ac_title')}>
      <FilterKitStyles />
      <p>{t('ac_intro', { n: d.max_days })}</p>
      <div className="ks-filters">
        <DateRange from={filter.from ?? d.from} to={filter.to ?? d.to} remember={false} onChange={(from, to) => setFilter({ ...filter, from, to })} />
        <select aria-label={t('ac_kind')} value={filter.act ?? ''} onChange={(e) => setFilter({ ...filter, act: e.target.value || undefined })}>
          <option value="">{t('ac_all')}</option>{d.log.counts.map((c) => <option key={c.action} value={c.action}>{c.label}</option>)}
        </select>
        <Btn onClick={() => setTurn((n) => n + 1)}>{t('o_refresh')}</Btn>
      </div>
      <div className="ks-stats">
        <div><span>{t('ac_band')}</span><b>{t(`ac_band.${d.band}`)}</b><small>{t(`ac_band.${d.band}.hint`)}</small></div>
        <div><span>{t('ac_orders')}</span><b>{s.orders.toLocaleString(f.locale)}</b></div>
        <div><span>{t('ac_events')}</span><b>{s.events.toLocaleString(f.locale)}</b></div>
        <div><span>{t('ac_last_order')}</span><b>{s.last_order_at ? dateTime(s.last_order_at, f) : t('ac_none')}</b></div>
      </div>
      <div className="ks-stats" style={{ marginTop: 'var(--space-3)' }}>
        <div role="group" aria-label={t('ac_goal')}><span>{t('ac_goal')}</span><b>{t('ac_goal_line', { today: g.today, yesterday: g.yesterday })}</b><Bar percent={g.percent} tone={g.reached ? 'success' : undefined} /><small>{!g.yesterday && !g.today ? t('ac_goal_empty') : g.reached || !g.remaining ? t('ac_goal_done') : t('ac_goal_left', { n: g.remaining })}</small></div>
        <div role="group" aria-label={t('ac_shift')}><span>{t('ac_shift')}</span><b>{t('ac_shift_line', { n: s.shift_covered, total: s.shift_total })}</b><Bar percent={s.shift_percent} cover /><small>{t('ac_shift_hint', { percent: s.shift_percent, start: d.shift.start, end: d.shift.end, hours: s.hours.toLocaleString(f.locale) })}</small></div>
      </div>
      <ActivityHours s={s} t={t} />
      <ActivityDays s={s} t={t} />
      <h3>{t('ac_board')}</h3>
      <p><small>{t('ac_board_hint')}</small></p>
      <div className="ks-lines"><table aria-label={t('ac_board')}><thead><tr><th>{t('dc_branch')}</th><th>{t('ac_hours')}</th><th>{t('ac_events')}</th></tr></thead>
        <tbody>{board.rows.length ? board.rows.map(branchRow) : <tr><td colSpan={3}>{t('ac_board_empty')}</td></tr>}{board.pinned ? branchRow(board.pinned) : null}</tbody></table></div>
      {board.hidden > 0 ? <Btn size="sm" onClick={() => setAll(true)}>{t('ac_more', { n: board.hidden })}</Btn> : all && d.board.length > 15 ? <Btn size="sm" onClick={() => setAll(false)}>{t('ac_less')}</Btn> : null}
      {d.unplaced ? <p><small>{t('ac_unplaced', { n: d.unplaced })}</small></p> : null}
      <h3>{t('ac_log')}</h3>
      <p>{d.log.counts.slice(0, 12).map((c) => <Badge key={c.action}>{c.label} {c.count.toLocaleString(f.locale)}</Badge>)}</p>
      <div className="ks-lines"><table aria-label={t('ac_log')}><thead><tr>{['ac_time', 'ac_user', 'ac_action', 'ac_device', 'ac_detail'].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{d.log.rows.length ? d.log.rows.map((r, i) => <tr key={i}><td>{dateTime(r.at, f)}</td><td>{r.user || '—'}</td><td>{r.label}</td><td>{r.device || '—'}</td><td>{r.detail || '—'}</td></tr>) : <tr><td colSpan={5}>{t('ac_log_empty')}</td></tr>}</tbody></table></div>
      {d.log.total > d.log.rows.length ? <p><small>{t('ac_log_cut', { n: d.log.rows.length, total: d.log.total })}</small></p> : null}
    </section>
  );
}
