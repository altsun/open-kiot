// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — CONTROLLER màn Hoàn hàng: phiếu trong khoảng ngày, và hộp Hoàn hàng của một đơn (một lần mở = một khoá, gửi lại không thành hai phiếu).
import { useMemo, useRef, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import { newId, type KeyedCall } from '../../model/http';
import { returnsApi, type Returnable, type ReturnBody, type ReturnDone, type ReturnRow } from '../../model/returns/api';
import { returnOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export function useReturns(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => returnsApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const [range, setRange] = useState(() => { const d = todayIso(); return { from: d, to: d }; });
  const [turn, setTurn] = useState(0);
  const list = useLoaded<ReturnRow[]>(counter.quay ? JSON.stringify([range, turn]) : null, () => api.list(range.from, range.to));
  return { ...counter, api, range, setRange: (from: string, to: string) => { if (from && to) setRange({ from, to }); }, list, order: returnOf(hash), refresh: () => setTurn((n) => n + 1) };
}
export type Returns = ReturnType<typeof useReturns>;

export function useReturnForm(r: Returns, quay: string, saleNo: string, saleId: string | null) {
  const { api, counters } = r;
  const key = useRef(newId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<ReturnDone | null>(null);
  const got = useLoaded<Returnable>(JSON.stringify([saleNo, saleId]), () => api.load(saleNo, saleId, [quay, ...(counters ?? []).map((c) => c.code).filter((c) => c !== quay)])).got;
  const submit = async (body: Omit<ReturnBody, 'quay' | 'sale_no'>, no: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { setDone(await api.create({ quay, sale_no: no, ...body }, key.current)); r.refresh(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return { got, busy, error, done, submit };
}
