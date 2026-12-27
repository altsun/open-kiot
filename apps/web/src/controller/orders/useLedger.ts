// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:13 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — CONTROLLER phiếu bán kế toán lập trong màn Đơn hàng: danh sách theo khoảng ngày và một phiếu đang mở. Hỏi hỏng thì chỉ thành câu báo, danh sách đơn của quầy vẫn dùng được.
import { useMemo } from 'react';
import type { KeyedCall } from '../../model/http';
import { ledgerApi, ledgerIdOf, ledgerNote, wantsLedger, type LedgerDetail, type LedgerItem, type LedgerList, type OrderFilter } from '../../model/orders/ledger';
import { useLoaded } from '../useLoaded';

const NONE: LedgerItem[] = [];
export function useLedger(call: KeyedCall, quay: string | null | undefined, range: { from: string; to: string }, filter: OrderFilter, openId: string | null, turn: number) {
  const api = useMemo(() => ledgerApi(call), [call]);
  const on = Boolean(quay) && wantsLedger(filter), docId = ledgerIdOf(openId);
  const list = useLoaded<LedgerList>(on ? JSON.stringify([quay, range, turn]) : null, () => api.list(quay!, range.from, range.to));
  const detail = useLoaded<LedgerDetail>(quay && docId ? JSON.stringify([quay, docId, turn]) : null, () => api.detail(quay!, docId!));
  const got = list.got && 'data' in list.got ? list.got.data : null;
  return { busy: list.busy, items: got?.items ?? NONE, linked: got?.linked ?? false, note: ledgerNote(list.got && 'error' in list.got ? 'failed' : got, range.from), docId, detail: detail.got };
}
export type Ledger = ReturnType<typeof useLedger>;
