// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:00 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — CONTROLLER màn Quản lý quỹ: chi nhánh, khoảng ngày, tự tải lại mỗi phút khi màn đang hiện (wpQuy.ts:16 của OpenPOS), ghi / xoá / cài đặt.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { fundApi, type Fund } from '../../model/fund/api';
import { branchesToPick, fixRange, fundOff, type FundRange } from '../../model/fund/rules';
import { saleApi, type Identity } from '../../model/sale/api';
import { useTabShown } from '../shell/usePageTabs';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export const REFRESH_MS = 60_000;
const SLOT = 'open-kiot-chi-nhanh';
/** Chi nhánh đang xem là tuỳ chọn hiển thị, không phải dữ liệu giao dịch. */
export const remembered = (tenant: string) => { try { return localStorage.getItem(`${SLOT}:${tenant}`); } catch { return null; } };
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
  // sổ đang tắt: bỏ số cũ trên màn, giữ câu báo trong lúc hỏi lại mỗi phút
  const shut = useRef<{ branch: string | null; of: string } | null>(null), offNow = fundOff(error);
  if (offNow !== null) { shut.current = { branch, of: offNow }; last.current = null; } else if (got && 'data' in got) shut.current = null;
  const off = shut.current?.branch === branch ? shut.current.of : null;
  const mustPick = error !== null && branchesToPick(error) !== null;
  useEffect(() => { if (error) learn(error); }, [error, learn]);
  const refresh = useCallback(() => setTurn((n) => n + 1), []), shown = useTabShown();
  useEffect(() => {
    if (!shown) return;
    const i = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, REFRESH_MS);
    return () => clearInterval(i);
  }, [refresh, shown]);
  return { ...counter, api, fund, busy, error: mustPick ? null : error, mustPick: mustPick && !busy, branch, branches, pick, refresh,
  }, [refresh]);
  return { ...counter, api, fund: off === null ? fund : null, off, busy, error: mustPick ? null : error, mustPick: mustPick && !busy, branch, branches, pick, refresh,
    setRange: (r: FundRange) => setRange(fixRange(r)) };
}
export type FundView = ReturnType<typeof useFund>;
