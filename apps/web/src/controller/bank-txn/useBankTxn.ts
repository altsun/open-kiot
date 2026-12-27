// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — CONTROLLER màn Giao dịch thanh toán: khoảng ngày đang gõ tách khỏi khoảng đang xem, bấm Tìm kiếm mới hỏi máy chủ.
import { useMemo, useState } from 'react';
import { bankTxnApi, type BankTxnApi, type BankTxnPage, type TxnQuery } from '../../model/bank-txn/api';
import type { KeyedCall } from '../../model/http';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export function useBankTxnPage(call: KeyedCall, known?: Identity) {
  return { ...useCounter(useMemo(() => saleApi(call), [call]), known), api: useMemo(() => bankTxnApi(call), [call]) };
}
export function useBankTxns(api: BankTxnApi, quay: string, today: string) {
  const [draft, setDraft] = useState({ from: today, to: today }), [turn, setTurn] = useState(0);
  const [q, setQ] = useState<TxnQuery>({ from: today, to: today, page: 0, size: 50 });
  const { got, busy } = useLoaded<BankTxnPage>(JSON.stringify([quay, q, turn]), () => api.list(quay, q));
  const bad = draft.from === '' || draft.to === '' || draft.from > draft.to, again = () => setTurn((n) => n + 1), cap = (d: string) => (d > today ? today : d);
  const search = () => { if (bad) return; setQ((x) => ({ ...x, ...draft, page: 0 })); again(); };
  return {
    q, draft, bad, got, busy, search, retry: again,
    range: (x: Partial<typeof draft>) => setDraft((o) => ({ from: cap(x.from ?? o.from), to: cap(x.to ?? o.to) })),
    size: (size: number) => setQ((x) => ({ ...x, size, page: 0 })), page: (page: number) => setQ((x) => ({ ...x, page })),
    /** Chưa đổi khoảng ngày thì tải lại đúng trang đang xem. */
    refresh: () => (draft.from === q.from && draft.to === q.to ? again() : search()),
  };
}
