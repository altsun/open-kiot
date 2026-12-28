// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:20 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER-GIAY — CONTROLLER loại voucher giấy quầy được nhận. Hỏi lại sau mỗi đơn và khi máy chủ báo loại không dùng được; chưa hỏi được thì hộp chia tiền không có dòng voucher.
import { useEffect, useState } from 'react';
import { errorCode } from '../../model/sale/attempt';
import type { SaleApi } from '../../model/sale/api';
import type { PaperVoucher } from '../../model/sale/split';

const NONE: PaperVoucher[] = [];
export function usePaperVouchers(api: SaleApi, quay: string | null, sold: string | null, wrong: unknown): PaperVoucher[] {
  const [got, setGot] = useState<{ quay: string; items: PaperVoucher[] } | null>(null);
  const stale = wrong && errorCode(wrong) === 'VOUCHER_TYPE_UNKNOWN' ? wrong : null;
  useEffect(() => {
    if (!quay) return;
    let off = false;
    api.paperVouchers(quay).then((items) => { if (!off) setGot({ quay, items }); }, () => undefined);
    return () => { off = true; };
  }, [api, quay, sold, stale]);
  return got && got.quay === quay ? got.items : NONE;
}
