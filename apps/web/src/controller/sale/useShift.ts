// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:36 AM Johnny Chu - Chu Hoàng Anh] L1-KHOA-QR — CONTROLLER ca của quầy trên màn bán và việc quầy nhận được chuyển khoản QR hay chưa. Tách khỏi useSale; hỏi QR như open-pos@104b3075:react/src/features/checkout/useQrReady.ts.
import { useCallback, useEffect, useState } from 'react';
import type { Shift, saleApi } from '../../model/sale/api';
import type { QrReady } from '../../model/sale/split';
import { useTabShown } from '../shell/usePageTabs';

// [2026-12-28 10:16 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU-2 — cửa hàng bắt buộc mở ca: chưa biết ca hoặc chưa mở ca thì chưa thanh toán (checkout/useCheckout.ts:34), vào màn bán thì nhắc mở ca một lần mỗi lần tải trang (shift/shiftDialogStore.ts:15)
const prompted = new Set<string>();
// [2027-01-01 03:28 AM Johnny Chu - Chu Hoàng Anh] CA-F7 — nhận luôn ca vừa mở rồi mới hỏi lại máy chủ: trước đó bấm F7 trong lúc chờ thì hộp Mở ca bật lại thay cho hộp Thanh toán

export function useShift(api: ReturnType<typeof saleApi>, quay: string | null, must: boolean) {
  const [shift, setShift] = useState<Shift | undefined>(undefined);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [turn, setTurn] = useState(0);
  const [qr, setQr] = useState<{ quay: string; ready: boolean; message: string } | null>(null);
  const shown = useTabShown();
  useEffect(() => {
    if (!quay) return;
    let off = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const ask = () => { api.shift(quay).then((v) => { if (!off) setShift(v); }, () => { if (!off) retry = setTimeout(ask, 5000); }); };
    ask();
    return () => { off = true; clearTimeout(retry); };
  }, [api, quay, turn]);
  useEffect(() => { setShift(undefined); }, [quay]);
  useEffect(() => { if (must && quay && shift !== undefined && !prompted.has(quay)) { prompted.add(quay); if (shift === null) setShiftOpen(true); } }, [must, quay, shift]);
  // Cấu hình QR có thể được duyệt giữa ca: hỏi lại khi quay về màn bán, khi mở ca và khi cửa sổ được dùng lại
  useEffect(() => {
    if (!quay || !shown) return;
    let off = false;
    const ask = () => { api.qrReady(quay).then((v) => { if (!off) setQr({ quay, ready: v.ready, message: v.message }); }, () => undefined); };
    ask();
    window.addEventListener('focus', ask);
    return () => { off = true; window.removeEventListener('focus', ask); };
  }, [api, quay, turn, shown]);
  const mine = qr && qr.quay === quay ? qr : null, qrReady: QrReady = mine ? mine.ready : null;
  return {
    shift, shiftOpen, shiftBlocks: !must || shift ? null : shift === null ? 'shift_none' as const : 'shift_loading' as const, setShiftOpen, qrReady,
    /** Vì sao QR đang khoá; null = dùng được hoặc chưa biết. */
    qrOff: mine && !mine.ready ? mine.message : null,
    openShift: useCallback(() => setShiftOpen(true), []),
    closeShift: useCallback(() => setShiftOpen(false), []),
    refreshShift: useCallback((now: Shift) => { setShift(now); setTurn((n) => n + 1); }, []),
  };
}
