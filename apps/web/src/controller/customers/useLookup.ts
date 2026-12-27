// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:27 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — CONTROLLER màn Tra cứu lịch sử toàn quốc: gõ rồi mới tra, chọn khách khớp, lọc theo chi nhánh, từng trang đơn.
import { useMemo, useRef, useState } from 'react';
import { customersApi, type Customer } from '../../model/customers/api';
import { lookupCall, notFound, parseLookup, type Lookup, type Said } from '../../model/customers/lookup';
import type { KeyedCall } from '../../model/http';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

/** Số khách khớp tối đa một lần tra. */
export const MATCH_MAX = 50;
type Result = { customers: Customer[] } | { said: Said } | { error: unknown } | null;

export function useLookup(call: KeyedCall, known?: Identity) {
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const api = useMemo(() => customersApi(call), [call]);
  const [text, setText] = useState('');
  const [result, setResult] = useState<Result>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<{ code: string; branch?: string; page: number } | null>(null);
  const [turn, setTurn] = useState(0);
  const asked = useRef(0); // lượt tra sau hoặc nút Xoá bỏ trả lời của lượt trước
  async function search() {
    const q = parseLookup(text), mine = ++asked.current;
    setAt(null);
    if (q.kind === 'invalid') { setBusy(false); setResult({ said: q.said }); return; }
    setBusy(true);
    let r: Result;
    try { const customers = await api.search(q.q, MATCH_MAX); r = customers.length ? { customers } : { said: notFound(q) }; } catch (error) { r = { error }; }
    if (mine !== asked.current) return;
    setBusy(false); setResult(r);
    if ('customers' in r) setAt({ code: r.customers[0]!.code, page: 1 });
  }
  const { got } = useLoaded<Lookup>(at ? JSON.stringify([at, turn]) : null, () => lookupCall(call, at!.code, at!.branch, at!.page));
  // đổi chi nhánh, đổi trang: thẻ khách và danh sách chi nhánh đứng yên trong lúc tải đơn
  const last = useRef<{ code: string; data: Lookup } | null>(null);
  if (at && got && 'data' in got) last.current = { code: at.code, data: got.data };
  return {
    ...counter, text, setText, busy, result, search, got, at,
    card: at && last.current?.code === at.code ? last.current.data : null,
    clear() { asked.current++; setBusy(false); setText(''); setResult(null); setAt(null); },
    pick: (code: string) => setAt({ code, page: 1 }),
    pickBranch: (branch?: string) => setAt((x) => x && { code: x.code, page: 1, ...(branch === undefined ? {} : { branch }) }),
    toPage: (page: number) => setAt((x) => x && { ...x, page }),
    retry: () => setTurn((n) => n + 1),
  };
}
export type LookupState = ReturnType<typeof useLookup>;
