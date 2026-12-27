// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L1-LECH-GIO — CONTROLLER độ lệch giờ máy chủ cho hộp QR và màn bán.
import { useSyncExternalStore } from 'react';
import { clockSkew, watchClock } from '../model/clock';

export const useClockSkew = (): number => useSyncExternalStore(watchClock, clockSkew);
