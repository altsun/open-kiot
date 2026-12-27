// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:33 PM Johnny Chu - Chu Hoàng Anh] L1-QR — CONTROLLER hộp chờ chuyển khoản: hỏi trạng thái 3 giây một lần, xác nhận đã nhận tiền, gia hạn mã, huỷ đơn. ADAPT open-pos@104b3075:react/src/features/checkout/QrDialog.tsx.
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — lấy mã VietQR của đơn; cổng ngân hàng đã nối thì mỗi lượt hỏi thêm ngân hàng, thấy đúng mã đúng tiền thì ghi nhận.
//   Mỗi việc giữ một khoá cho tới khi máy chủ trả lời, nên bấm lại sau mất mạng không làm hai lần.
import { useEffect, useRef, useState } from 'react';
import { newId } from '../../model/http';
import { useClockSkew } from '../useClock';
import type { Cancelled, OrderDetail, OrdersApi, QrCode } from '../../model/orders/api';
import type { Receipt } from '../../model/sale/api';
import { QR_POLL_MS, confirmKey, isWaiting, secondsLeft } from '../../model/sale/qr';

export interface QrEvents { onPaid: (o: OrderDetail) => void; onCancelled: (o: Cancelled) => void }
type Busy = 'confirm' | 'renew' | 'cancel' | null;

export function useQr(api: OrdersApi, first: Receipt, on: QrEvents) {
  const [order, setOrder] = useState<Receipt>(first);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<unknown>(null);
  const [now, setNow] = useState(() => Date.now()), skew = useClockSkew(); // hạn mã là giờ máy chủ
  const [code, setCode] = useState<{ data: QrCode } | { error: unknown } | null>(null);
  /** Khách chuyển đúng mã mà sai số tiền: lời nhắc của máy chủ. */
  const [mismatch, setMismatch] = useState('');
  const auto = useRef(false);
  const events = useRef(on);
  events.current = on;
  const over = useRef(false);
  const keys = useRef<Partial<Record<'renew' | 'cancel', string>>>({});
  const id = first.sale_id;

  const settle = (o: OrderDetail) => {
    if (over.current) return;
    if (isWaiting(o)) { setOrder(o); return; }
    over.current = true;
    if (o.sale_status === 'voided') events.current.onCancelled(o); else events.current.onPaid(o);
  };
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => {
    let off = false;
    void api.qrCode(id).then((data) => { if (!off) { auto.current = data.auto_check; setCode({ data }); } }, (error: unknown) => { if (!off) setCode({ error }); });
    return () => { off = true; };
  }, [api, id]);
  useEffect(() => {
    let off = false, timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const o = await api.detail(id);
      if (off) return;
      settle(o);
      if (over.current || !auto.current) return;
      const c = await api.qrStatus(id);
      if (off) return;
      if (c.state !== 'checking') setMismatch(c.state === 'mismatch' ? c.message : '');
      if (c.state !== 'match') return;
      const r = await api.qrCheck(id, newId()); // máy chủ đọc lại ngân hàng; gọi nhiều lần vẫn một khoản thu
      if (!off && r.sale) settle(r.sale);
    };
    const ask = () => { timer = setTimeout(() => { void look().catch(() => undefined).then(() => { if (!off && !over.current) ask(); }); }, QR_POLL_MS); };
    ask();
    return () => { off = true; clearTimeout(timer); };
  }, [api, id]);

  const run = async (what: Exclude<Busy, null>, send: () => Promise<OrderDetail>) => {
    if (busy || over.current) return;
    setBusy(what);
    setError(null);
    try {
      const o = await send();
      if (what !== 'confirm') delete keys.current[what];
      settle(o);
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0;
      if (what !== 'confirm' && status >= 400 && status < 500) delete keys.current[what]; // máy chủ đã từ chối ⇒ lần sau là việc mới
      setError(e);
    } finally { setBusy(null); }
  };
  const key = (what: 'renew' | 'cancel') => (keys.current[what] ??= newId());
  return {
    order, busy, error, code, mismatch, left: secondsLeft(order.qr!.expires_at, now + skew),
    confirm: (note: string) => run('confirm', () => api.qrConfirm(id, order.qr!.amount, note.trim(), confirmKey(id))),
    renew: () => run('renew', () => api.qrRenew(id, key('renew'))),
    cancel: () => run('cancel', () => api.cancel(id, key('cancel'))),
  };
}
