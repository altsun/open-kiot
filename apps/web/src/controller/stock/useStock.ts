// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — CONTROLLER nhóm màn Kho: quầy, chi nhánh đang xem (hỏi một lần khi cửa hàng nhiều chi nhánh), ô tìm mã có trễ gõ.
import { useEffect, useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { branchesToPick } from '../../model/fund/rules';
import { saleApi, type Identity } from '../../model/sale/api';
import { stockApi } from '../../model/stock/api';
import { useBranch } from '../fund/useFund';
import { useCounter } from '../sale/useCounter';
import { useFresh } from '../useFresh';

export function useStock(call: KeyedCall, known?: Identity) {
  const api = useMemo(() => stockApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const { branch, branches, pick, learn } = useBranch(counter.who?.tenantId);
  // câu hỏi rỗng: máy chủ chỉ kiểm chi nhánh và quyền, chưa đọc số nào
  const gate = useFresh(counter.quay ? `chi-nhanh:${branch}` : null, () => api.find(branch, ''));
  const mustPick = gate.error !== null && branchesToPick(gate.error) !== null;
  useEffect(() => { if (gate.error) learn(gate.error); }, [gate.error, learn]);
  return { ...counter, /** Đơn vị và người đang đăng nhập: chỗ giữ ý định gửi dở. */ scope: `${counter.who?.tenantId}:${counter.who?.userId}`, call, api, branch, branches, pick, mustPick, ready: gate.data !== null, error: mustPick ? null : gate.error, retry: gate.again };
}
export type StockView = ReturnType<typeof useStock>;

/** Giá trị sau khi ngừng đổi `ms` mili giây (ô lọc hỏi máy chủ). */
export function useSettled<T>(value: T, ms: number): T {
  const [x, setX] = useState(value);
  useEffect(() => { const t = setTimeout(() => setX(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return x;
}
/** Gõ xong 250 ms mới hỏi máy chủ; chữ trống thì không hỏi. */
export function useFind<T>(scope: string, text: string, find: (q: string) => Promise<T[]>): { q: string; rows: T[] | null; error: unknown } {
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const r = useFresh(q ? JSON.stringify([scope, q]) : null, () => find(q));
  return { q, rows: r.data, error: r.error };
}
