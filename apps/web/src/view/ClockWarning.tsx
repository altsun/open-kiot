// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L1-LECH-GIO — VIEW dải đỏ khi giờ máy chủ và giờ máy bán lệch quá một phút (ClockSkewWarning, open-pos@104b3075:react/src/features/sale/parts/SaleToolbar.tsx:163).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useClockSkew } from '../controller/useClock';
import { skewMinutes, skewWarns } from '../model/clock';

export function ClockWarning({ t }: { t: ShellT }) {
  const skew = useClockSkew();
  return skewWarns(skew) ? <p className="ks-problem ks-clock" role="alert" data-testid="clock">{t(skew < 0 ? 'clock_slow' : 'clock_fast', { n: skewMinutes(skew) })}</p> : null;
}
