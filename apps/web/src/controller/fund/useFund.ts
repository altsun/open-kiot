// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:00 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — CONTROLLER màn Quản lý quỹ: chi nhánh, khoảng ngày, tự tải lại mỗi phút khi màn đang hiện (wpQuy.ts:16 của OpenPOS), ghi / xoá / cài đặt.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newId, type KeyedCall } from '../../model/http';
import { fundApi, type Fund } from '../../model/fund/api';
import { branchesToPick, fixRange, type FundRange } from '../../model/fund/rules';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export const REFRESH_MS = 60_000;
const SLOT = 'open-kiot-chi-nhanh';
/** Chi nhánh đang xem là tuỳ chọn hiển thị, không phải dữ liệu giao dịch. */
const remembered = (tenant: string) => { try { return localStorage.getItem(`${SLOT}:${tenant}`); } catch { return null; } };
const remember = (tenant: string, b: string) => { try { localStorage.setItem(`${SLOT}:${tenant}`, b); } catch { /* nuot-loi: không nhớ được thì lần sau chọn lại */ } };

/** Chi nhánh đang xem: cửa hàng một chi nhánh thì không hỏi; nhiều chi nhánh thì chọn một lần, máy nhớ. */
export function useBranch(tenant: string | undefined) {
  const [picked, setPicked] = useState<string | null>(null);
  const [list, setList] = useState<string[]>([]);
  const branch = picked ?? (tenant && list.length > 0 && list.includes(remembered(tenant) ?? '\0') ? remembered(tenant) : null);
  return {
    branch, branches: list,
    pick: useCallback((b: string) => { if (tenant) remember(tenant, b); setPicked(b); }, [tenant]),
    /** Lỗi "phải chọn chi nhánh" ⇒ nhận danh sách; lỗi khác ⇒ false. */
    learn: useCallback((e: unknown) => { const b = branchesToPick(e); if (b) setList((x) => (x.join() === b.join() ? x : b)); return b !== null; }, []),
  };
}

export function useFund(call: KeyedCall, known?: Identity) {
  const api = useMemo(() => fundApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const { branch, branches, pick, learn } = useBranch(counter.who?.tenantId);
  /** Trống = máy chủ chọn 30 ngày tới hôm nay. */
  const [range, setRange] = useState<Partial<FundRange>>({});
  const [turn, setTurn] = useState(0);
  const view = JSON.stringify([branch, range]);
  const { got, busy } = useLoaded<Fund>(counter.quay ? JSON.stringify([view, turn]) : null, () => api.book(branch, range));
  // tải lại cùng một khoảng thì giữ số cũ trên màn cho tới khi có số mới
  const last = useRef<{ view: string; fund: Fund } | null>(null);
  if (got && 'data' in got) last.current = { view, fund: got.data };
  const fund = got && 'data' in got ? got.data : last.current?.view === view ? last.current.fund : null;
  const error = got && 'error' in got ? got.error : null;
  const mustPick = error !== null && branchesToPick(error) !== null;
  useEffect(() => { if (error) learn(error); }, [error, learn]);
  const refresh = useCallback(() => setTurn((n) => n + 1), []);
  useEffect(() => {
    const i = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, REFRESH_MS);
    return () => clearInterval(i);
  }, [refresh]);
  return { ...counter, api, fund, busy, error: mustPick ? null : error, mustPick: mustPick && !busy, branch, branches, pick, refresh,
    setRange: (r: FundRange) => setRange(fixRange(r)) };
}
export type FundView = ReturnType<typeof useFund>;

/** Một hộp ghi = một khoá: gửi lại sau lỗi mạng không thành hai khoản. */
export function useSend(done: () => void) {
  const key = useRef(newId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const send = async (f: (key: string) => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await f(key.current); done(); } catch (e) { setError(e); setBusy(false); }
  };
  return { busy, error, send };
}
