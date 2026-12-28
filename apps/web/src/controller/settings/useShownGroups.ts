// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — CONTROLLER mục Nhóm hàng ở màn bán.
import { useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { shownGroupsApi, type ShownGroups } from '../../model/settings/shown-groups';
import { useLoaded } from '../useLoaded';

export function useShownGroups(call: KeyedCall) {
  const api = useMemo(() => shownGroupsApi(call), [call]);
  const [turn, setTurn] = useState(0);
  const { got } = useLoaded<ShownGroups>(`nhom-hien:${turn}`, api.list);
  const reload = () => setTurn((n) => n + 1);
  return { got, reload, save: async (branch: string, chosen: string[]) => { await api.save(branch, chosen); reload(); } };
}
