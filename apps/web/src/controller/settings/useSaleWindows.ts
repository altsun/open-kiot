// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:42 PM Johnny Chu - Chu Hoàng Anh] P5-KG — CONTROLLER mục Khung giờ bán: danh sách chi nhánh, lưu từng chi nhánh.
import { useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { saleWindowApi, type BranchWindow, type WindowForm } from '../../model/settings/sale-window';
import { useLoaded } from '../useLoaded';

export function useSaleWindows(call: KeyedCall) {
  const api = useMemo(() => saleWindowApi(call), [call]);
  const [turn, setTurn] = useState(0);
  const { got } = useLoaded<BranchWindow[]>(`khung-gio:${turn}`, api.list);
  const reload = () => setTurn((n) => n + 1);
  return { got, reload, save: async (branch: string, f: WindowForm) => { await api.save(branch, f); reload(); } };
}
