// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW thanh hoá đơn. ADAPT open-pos@104b3075:react/src/features/sale/legacy/LegacyInvoiceTabs.tsx: hoá đơn có hàng thì hỏi trước khi đóng / xoá giỏ (Confirm của lõi); hoá đơn chờ máy chủ xác nhận không đóng được.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { EffectsButton } from './hieu-ung/ThemeEffects'; // L2-HIEU-UNG
import { MAX_TABS, activeTab, addTab, closeTab, isLocked, resetTab, selectTab, type CartTab } from '../../model/sale/cart';

type Asking = { kind: 'close' | 'clear'; tab: CartTab };

export function SaleTabs({ s, t, focus, onFocus }: { s: Sale; t: ShellT; focus: boolean; onFocus: () => void }) {
  const { cart } = s;
  const [asking, setAsking] = useState<Asking | null>(null);
  const { tabs, activeId } = cart.state;
  const active = activeTab(cart.state);
  const run = (a: Asking) => { cart.apply((s, e) => (a.kind === 'close' ? closeTab : resetTab)(s, a.tab.id, e)); setAsking(null); };
  const full = tabs.length >= MAX_TABS;
  return (
    <div className="ks-tabs">
      {tabs.map((x) => (
        <span key={x.id} className="ks-tab" data-active={x.id === activeId || undefined} data-locked={isLocked(x) || undefined}>
          <button type="button" aria-pressed={x.id === activeId} onClick={() => cart.apply((s) => selectTab(s, x.id))}>
            {t('tab', { no: x.no })}{x.lines.length ? ` (${x.lines.length})` : ''}{isLocked(x) ? <em>{t('tab_pending')}</em> : null}
          </button>
          {tabs.length > 1 && !isLocked(x)
            ? <button type="button" className="ks-x" aria-label={t('tab_close', { no: x.no })} onClick={() => (x.lines.length ? setAsking({ kind: 'close', tab: x }) : run({ kind: 'close', tab: x }))}>×</button> : null}
        </span>
      ))}
      <button type="button" className="ks-add" title={full ? t('tab_max', { n: MAX_TABS }) : t('tab_new')} aria-label={t('tab_new')} disabled={full} onClick={() => cart.apply((s, e) => addTab(s, e))}>+</button>
      <span className="ks-gap" />
      <Btn size="sm" className="ks-focus" aria-pressed={focus} title={t(focus ? 'focus_off' : 'focus_hint')} onClick={onFocus}>{t(focus ? 'focus_off' : 'focus_on')}</Btn>
      <EffectsButton quay={s.quay} t={t} />
      {active.exchange ? null : <Btn size="sm" disabled={!s.canManual || isLocked(active)} title={s.canManual ? undefined : t('manual_denied')} onClick={s.openGift}>{t('gift_title')}</Btn>}
      <Btn size="sm" disabled={active.lines.length === 0 || isLocked(active)} onClick={() => setAsking({ kind: 'clear', tab: active })}>{t('clear')}</Btn>
      <Confirm open={asking !== null} title={asking?.kind === 'clear' ? t('clear_title') : t('close_title', { no: asking?.tab.no ?? '' })}
        consequence={t('close_text', { no: asking?.tab.no ?? '', count: asking?.tab.lines.length ?? 0 })}
        confirmLabel={asking?.kind === 'clear' ? t('clear_yes') : t('close_yes')} onConfirm={() => asking && run(asking)} onCancel={() => setAsking(null)} />
    </div>
  );
}
