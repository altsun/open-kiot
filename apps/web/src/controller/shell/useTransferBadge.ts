// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:54 PM Johnny Chu - Chu Hoàng Anh] L1-TAB — CONTROLLER số trên tab Phiếu chuyển kho: phiếu về đang chờ nhận và đề nghị đang chờ mình duyệt, hỏi lại mỗi phút (useTransferBadge của OpenPOS).
import { useEffect, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { saleApi } from '../../model/sale/api';
import { stockTransferApi } from '../../model/stock/transfer-api';
import { REFRESH_MS, remembered } from '../fund/useFund';

export interface TransferBadge { receipts: number; approvals: number; total: number }
const NONE: TransferBadge = { receipts: 0, approvals: 0, total: 0 };

/** Chưa hỏi được (cửa hàng nhiều chi nhánh mà máy chưa chọn, không có quyền, mất mạng) thì không hiện số. */
export function useTransferBadge(call: KeyedCall, on: boolean): TransferBadge {
  const [badge, setBadge] = useState(NONE);
  useEffect(() => {
    if (!on) return;
    let off = false;
    const api = stockTransferApi(call), who = saleApi(call).me();
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      who.then((i) => api.waiting(remembered(i.tenantId))).then((x) => { if (!off) setBadge((o) => (o.receipts === x.receipts && o.approvals === x.approvals ? o : { ...x, total: x.receipts + x.approvals })); }, () => { if (!off) setBadge(NONE); });
    };
    ask();
    const i = setInterval(ask, REFRESH_MS);
    return () => { off = true; clearInterval(i); };
  }, [call, on]);
  return badge;
}
