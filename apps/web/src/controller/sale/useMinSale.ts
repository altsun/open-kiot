// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:04 PM Johnny Chu - Chu Hoàng Anh] L1-TOI-THIEU — CONTROLLER tổng đơn tối thiểu ở quầy: hỏi khi vào quầy và khi máy chủ báo dưới mức. Chưa biết mức thì không chặn, máy chủ vẫn kiểm lúc ghi đơn.
import { useCallback, useEffect, useState } from 'react';
import { errorCode } from '../../model/sale/attempt';
import type { SaleApi } from '../../model/sale/api';
import { minus, sign } from '../../model/sale/money';

export function useMinSale(api: SaleApi, quay: string | null, total: string | null, wrong: unknown) {
  const [got, setGot] = useState<{ quay: string; min: number } | null>(null);
  const load = useCallback(async (): Promise<void> => { if (quay) await api.minTotal(quay).then((min) => setGot({ quay, min }), () => undefined); }, [api, quay]);
  const stale = wrong && errorCode(wrong) === 'BELOW_MIN_TOTAL' ? wrong : null;
  useEffect(() => { void load(); }, [load, stale]);
  const min = got && got.quay === quay ? String(got.min) : '0';
  return { min, low: total !== null && sign(minus(total, min)) < 0, load };
}
