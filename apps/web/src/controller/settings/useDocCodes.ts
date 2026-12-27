// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] P5-MP — CONTROLLER mục Mã phiếu: danh sách chi nhánh, lưu từng chi nhánh.
import { useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { docCodeApi, type DocCode, type DocCodeForm } from '../../model/settings/doc-code';
import { useLoaded } from '../useLoaded';

export function useDocCodes(call: KeyedCall) {
  const api = useMemo(() => docCodeApi(call), [call]);
  const [turn, setTurn] = useState(0);
  const { got } = useLoaded<DocCode[]>(`ma-phieu:${turn}`, api.list);
  const reload = () => setTurn((n) => n + 1);
  return { got, reload, save: async (branch: string, f: DocCodeForm) => { await api.save(branch, f); reload(); } };
}
