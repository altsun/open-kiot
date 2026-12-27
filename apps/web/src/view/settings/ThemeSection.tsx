// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:47 PM Johnny Chu - Chu Hoàng Anh] P5-GD — VIEW mục Giao diện máy bán: thẻ từng giao diện có xem trước, hỏi lại rồi đổi ngay, không phải tải lại trang. ADAPT open-pos@104b3075:react/src/features/backoffice/ShopThemePage.tsx.
import { useMemo, useState } from 'react';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { shopInfo } from '../../controller/print/shop-info';
import { useLoaded } from '../../controller/useLoaded';
import { shopInfoApi, type ShopInfo } from '../../model/print/shop';
import { cashierError } from '../../model/sale/errors';
import { accentAt, DEFAULT_THEME, saveAccent, saveTheme, stripOf, themeAt, THEMES, THEME_KEYS, type ThemeKey } from '../../model/settings/theme';
import { AskSheet } from '../stock/AskSheet';
import { AccentPanel, ThemeReportPanel } from './AccentPanel';
import type { SectionProps } from './SettingsPage';

export function ThemeSection({ call, scope, quay, canEdit, canRead, t, f }: SectionProps) {
  const api = useMemo(() => shopInfoApi(call), [call]), [turn, setTurn] = useState(0), [ask, setAsk] = useState<ThemeKey | null>(null);
  const { got } = useLoaded<ShopInfo>(`giao-dien:${turn}`, api.get);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const now = themeAt(got.data, quay), branch = got.data.counters.find((c) => c.code === quay)?.branch ?? '', name = (k: ThemeKey) => t(`th_n.${k}`);
  const change = async (key: ThemeKey) => { await saveTheme(call, branch, key); shopInfo.set(await api.get()); };
  const accent = accentAt(got.data, quay), recolor = async (color: string) => { await saveAccent(call, branch, color); shopInfo.set(await api.get()); setTurn((n) => n + 1); };
  return (
    <section aria-label={t('th_title')}>
      <p>{t('th_intro', { branch: branch || t('dc_no_branch') })}</p>
      <Btn disabled={now === DEFAULT_THEME} onClick={() => setAsk(DEFAULT_THEME)}>{t('th_reset')}</Btn>
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--space-3)', padding: 0, listStyle: 'none' }}>
        {THEME_KEYS.map((k) => {
          const x = THEMES[k], on = k === now;
          return (
            <li key={k}>
              <button type="button" aria-pressed={on} onClick={() => { if (!on) setAsk(k); }}
                style={{ width: '100%', height: '100%', padding: 0, textAlign: 'left', font: 'inherit', color: 'inherit', cursor: on ? 'default' : 'pointer', overflow: 'hidden', background: 'var(--card)', border: on ? '2px solid var(--primary)' : '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                <span aria-hidden style={{ display: 'block', height: 72, background: x?.canvas ?? 'var(--muted)' }}>
                  <span style={{ display: 'block', height: 4, background: x ? stripOf(x) : undefined }} />
                  <span style={{ display: 'flex', gap: 8, padding: 10 }}><span style={{ flex: 1, height: 44, borderRadius: 6, background: x?.card ?? 'white', border: `1px solid ${x?.line ?? 'var(--border)'}` }} /><span style={{ width: 48, height: 44, borderRadius: 6, background: x?.primary ?? 'var(--info)' }} /></span>
                </span>
                <span style={{ display: 'grid', gap: 4, padding: 'var(--space-3)' }}>
                  <b>{name(k)} {k === DEFAULT_THEME ? <Badge>{t('th_default')}</Badge> : null}{on ? <Badge tone="info">{t('th_on')}</Badge> : null}</b>
                  <small>{t(`th_d.${k}`)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <AccentPanel key={branch} now={accent} save={recolor} canEdit={canEdit} t={t} f={f} />
      {canRead ? <ThemeReportPanel call={call} turn={String(turn)} t={t} f={f} /> : null}
      {ask ? <AskSheet scope={scope} ask={{ slot: `giao-dien:${branch}:${ask}`, title: t('th_ask'), text: t('th_ask_text', { name: name(ask) }), yes: t('th_yes'), run: () => change(ask) }} onDone={() => { setAsk(null); setTurn((n) => n + 1); }} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </section>
  );
}
