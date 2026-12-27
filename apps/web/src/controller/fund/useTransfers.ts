// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — CONTROLLER màn Phiếu chuyển tiền: chi nhánh, danh sách, form theo địa chỉ trang.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { branchesToPick } from '../../model/fund/rules';
import { transferApi, type TransferForm, type TransferList } from '../../model/fund/transfer-api';
import { transferOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';
import { useBranch } from './useFund';

export function useTransfers(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => transferApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const { branch, branches, pick, learn } = useBranch(counter.who?.tenantId);
  const at = useMemo(() => transferOf(hash), [hash]);
  const [turn, setTurn] = useState(0);
  const list = useLoaded<TransferList>(counter.quay ? JSON.stringify([branch, turn]) : null, () => api.list(branch));
  const error = list.got && 'error' in list.got ? list.got.error : null;
  const mustPick = error !== null && branchesToPick(error) !== null;
  useEffect(() => { if (error) learn(error); }, [error, learn]);
  const data = list.got && 'data' in list.got ? list.got.data : null;
  // form chỉ hỏi khi đã biết chi nhánh (danh sách đã về)
  const form = useLoaded<TransferForm>(at.form && data ? JSON.stringify([branch, at.edit, turn]) : null, () => api.form(branch, at.edit));
  return { ...counter, api, data, busy: list.busy, error: mustPick ? null : error, mustPick, branch, branches, pick, form, editRef: at.edit, formOpen: at.form,
    refresh: useCallback(() => setTurn((n) => n + 1), []) };
}
export type Transfers = ReturnType<typeof useTransfers>;
