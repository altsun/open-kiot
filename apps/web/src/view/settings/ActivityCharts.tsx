// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:07 PM Johnny Chu - Chu Hoàng Anh] P5-NK — VIEW phần hình của Nhật ký hoạt động: thanh tỉ lệ, cột khung giờ, bảng từng ngày.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { coverTone, hourBars, minutesText, type ActivityReport } from '../../model/activity/report';

const COLOR = { success: 'var(--success)', warning: 'var(--warning)', danger: 'var(--destructive)' } as const;
export function Bar({ percent, tone, cover }: { percent: number; tone?: keyof typeof COLOR; cover?: boolean }) {
  const k = cover ? coverTone(percent) : tone;
  return <span aria-hidden style={{ display: 'block', height: 8, borderRadius: 4, background: 'var(--muted)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.min(100, Math.max(2, percent))}%`, background: k ? COLOR[k] : 'var(--primary)' }} /></span>;
}
const two = (h: number) => String(h).padStart(2, '0');

export function ActivityHours({ s, t }: { s: ActivityReport['summary']; t: ShellT }) {
  return (
    <>
      <h3>{t('ac_hours_title')}</h3>
      <p><small>{t('ac_hours_hint')}{s.peak_hour === null ? '' : ` ${t('ac_peak', { hour: two(s.peak_hour) })}`}</small></p>
      <ol aria-label={t('ac_hours_title')} style={{ display: 'flex', gap: 4, height: 150, padding: 0, margin: 0, listStyle: 'none', overflowX: 'auto' }}>
        {hourBars(s.by_hour).map((h) => (
          <li key={h.hour} title={t('ac_hour_tip', { hour: two(h.hour), orders: h.orders, events: h.events })} style={{ flex: '1 0 26px', display: 'grid', gridTemplateRows: '18px 1fr 18px', textAlign: 'center', fontSize: 12 }}>
            <span>{h.orders || ''}</span>
            <span aria-hidden style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', insetInline: 0, bottom: 0, height: `${Math.max(2, h.events_pct)}%`, background: 'var(--border)', borderRadius: '3px 3px 0 0' }} />
              <span style={{ position: 'absolute', insetInline: 0, bottom: 0, height: `${h.orders_pct}%`, background: 'var(--primary)', borderRadius: '3px 3px 0 0' }} />
            </span>
            <span>{h.hour}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function ActivityDays({ s, t }: { s: ActivityReport['summary']; t: ShellT }) {
  return (
    <>
      <h3>{t('ac_days')}</h3>
      <div className="ks-lines"><table aria-label={t('ac_days')}><thead><tr>{['ac_day', 'ac_orders', 'ac_events', 'ac_first', 'ac_last', 'ac_minutes', 'ac_cover'].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{s.by_day.map((d) => <tr key={d.date}><td>{d.date.split('-').reverse().join('/')}</td><td>{d.orders}</td><td>{d.events}</td><td>{d.first_at || '—'}</td><td>{d.last_at || '—'}</td><td>{minutesText(d.minutes, t('ac_minute'))}</td><td>{d.hours_active}/{s.shift_total}h<Bar percent={(d.hours_active / s.shift_total) * 100} cover /></td></tr>)}</tbody></table></div>
    </>
  );
}
