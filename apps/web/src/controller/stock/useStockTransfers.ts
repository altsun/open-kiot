// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:19 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — CONTROLLER màn Phiếu chuyển kho: chi nhánh, khoảng ngày, chế độ cần xử lý, lần chuyển đang mở theo địa chỉ trang.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import type { KeyedCall } from '../../model/http';
import { branchesToPick } from '../../model/fund/rules';
import { stockMoveOf, stockMoveTodo } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { buildFlow, nearDays } from '../../model/stock/flow';
import { stockTransferApi, type Days, type Rows, type StockRequest, type Ticket } from '../../model/stock/transfer-api';
import { useBranch } from '../fund/useFund';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

const ANY: Days = { from: '', to: '' };

export function useStockTransfers(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => stockTransferApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const { branch, branches, pick, learn } = useBranch(counter.who?.tenantId);
  const [today] = useState(todayIso);
  const [days, setDays] = useState<Days>(() => nearDays(today));
  /** Chỉ các dòng đang chờ chi nhánh mình, mọi ngày. */
  const [focus, setFocus] = useState(() => stockMoveTodo(hash));
  useEffect(() => { if (stockMoveTodo(hash)) setFocus(true); }, [hash]); // bấm tab đang nháy số khi đã ở màn này
  const [turn, setTurn] = useState(0);
  const range = focus ? ANY : days;
  const list = useLoaded<Rows>(counter.quay ? JSON.stringify([branch, range, turn]) : null, () => api.rows(branch, range));
  const error = list.got && 'error' in list.got ? list.got.error : null, mustPick = error !== null && branchesToPick(error) !== null;
  useEffect(() => { if (error) learn(error); }, [error, learn]);
  const data = list.got && 'data' in list.got ? list.got.data : null;
  const open = useMemo(() => stockMoveOf(hash), [hash]);
  const detail = useLoaded<{ request: StockRequest | null; ticket: Ticket | null }>(open && data ? JSON.stringify([open, turn]) : null, async () => {
    const request = open!.request ? await api.request(open!.request) : null, ref = open!.ticket ?? request?.transfer?.transfer_ref;
    return { request, ticket: ref ? await api.ticket(ref) : null };
  });
  return {
    ...counter, call, /** Đơn vị và người đang đăng nhập: chỗ giữ ý định gửi dở. */ scope: `${counter.who?.tenantId}:${counter.who?.userId}`, api, today, busy: list.busy, data, flows: useMemo(() => (data ? buildFlow(data) : []), [data]), error: mustPick ? null : error, mustPick, branch, branches, pick, days, focus, open, detail,
    filterDays: useCallback((d: Days) => { setFocus(false); setDays(d); }, []), setFocus,
    refresh: useCallback(() => setTurn((n) => n + 1), []),
  };
}
export type StockTransfers = ReturnType<typeof useStockTransfers>;
