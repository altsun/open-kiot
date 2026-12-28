// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 11:06 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — VIEW dải bán dự phòng: chế độ, đơn chờ gửi, số phiếu dự trữ, giờ danh mục, gửi lại, bật / tắt. ADAPT open-pos@104b3075:react/src/features/fallback/FallbackBanner.tsx.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Net } from '../../controller/offline/useOffline';
import type { Sale } from '../../controller/sale/useSale';
import { POOL_WARN } from '../../model/offline/code-pool';
import { promoFresh } from '../../model/offline/local-quote';
import { showMoney, type Fmt } from '../../model/sale/money';

const at = (iso: string, f: Fmt) => dateTime(new Date(iso), f);

export function OfflineBanner({ net, t, f }: { net: Net; t: ShellT; f: Fmt }) {
  const { engine, active, left, refused, codes, ready, news } = net, some = left.waiting + left.refused > 0;
  return (
    <>
      {news ? <p className="ks-warn" role="status" data-testid="offline-sent">{t('off_sent', { n: news.sent })}{news.review.length ? ` ${t('off_review', { n: news.review.length, why: news.review.slice(0, 3).join('; ') })}` : ''} <Btn size="sm" onClick={engine.seen}>OK</Btn></p> : null}
      {active || some || (net.allowed && net.stale && net.syncedAt) ? (
        <div className="ks-offline" role="status" data-testid="offline" data-active={active}>
          <b>{t(active ? 'off_on' : some ? 'off_left' : 'off_stale')}{active && net.manual ? ` ${t('off_manual')}` : ''}</b>
          <span>
            {net.login ? `${t('off_login')} ` : active ? `${t('off_why')} ` : ''}
            {some ? `${t('off_waiting', { n: left.waiting + left.refused, total: showMoney(left.total, f) })} ${t('off_keep')} ` : ''}
            {refused.length ? `${t('off_refused', { n: refused.length, why: refused.slice(0, 3).join('; ') })} ` : ''}
            {active ? `${t(!ready ? 'off_no_range' : codes === 0 ? 'off_codes_none' : codes <= POOL_WARN ? 'off_codes_low' : 'off_codes', { n: codes })} ` : ''}
            {net.syncedAt ? t('off_synced', { at: at(net.syncedAt, f) }) : ''}
          </span>
          {some ? <Btn size="sm" disabled={net.sending} onClick={() => void engine.push(true)}>{t(net.sending ? 'off_sending' : 'off_send')}</Btn> : null}
          {active && left.waiting === 0 ? <Btn size="sm" onClick={engine.turnOff}>{t('off_turn_off')}</Btn> : null}
          {!active && net.allowed && net.syncedAt ? <Btn size="sm" onClick={engine.turnOn}>{t('off_turn_on')}</Btn> : null}
        </div>
      ) : null}
    </>
  );
}

/** Khuyến mại trên giỏ không do máy chủ tính lúc này (POS-UIA-439). */
export function OfflinePromoNote({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const { net, quote } = s;
  if (quote.status !== 'ok' || quote.quote.promo?.fingerprint !== '' || !net.syncedAt) return null;
  const fresh = promoFresh(net.syncedAt, net.engine.now());
  return fresh && quote.quote.promo.applied.length === 0 ? null : <p className="ks-warn" role="status" data-testid="offline-promo">{fresh ? t('off_promo_at', { at: at(net.syncedAt, f) }) : t('off_promo_none')}</p>;
}
