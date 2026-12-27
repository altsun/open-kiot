// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] P5-TT — CONTROLLER mục Đơn tối thiểu.
import { useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { minTotalApi } from '../../model/settings/min-total';
import { useLoaded } from '../useLoaded';

export function useMinTotal(call: KeyedCall) {
  const api = useMemo(() => minTotalApi(call), [call]);
  const [turn, setTurn] = useState(0), { got } = useLoaded<number>(`don-toi-thieu:${turn}`, api.get);
  return { got, reload: () => setTurn((n) => n + 1), save: api.save };
}
