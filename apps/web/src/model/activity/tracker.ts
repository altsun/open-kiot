// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:07 PM Johnny Chu - Chu Hoàng Anh] P5-NK — MODEL ghi việc chỉ xem (tìm hàng, tìm khách, mở lại đơn, in, xem báo cáo) rồi gửi theo lô lúc rảnh. ADAPT open-pos@104b3075:assets/js/pos-activity-beacon.js: gộp một mạch gõ thành một lần tìm; hỏng thì bỏ, không bao giờ làm hỏng việc bán.
import { newId, type KeyedCall } from '../http';

export type Tracked = 'app_open' | 'product_search' | 'customer_search' | 'order_reopen' | 'order_print' | 'order_list' | 'report_view' | 'report_export';
/** Hàm đọc nào của máy chủ ứng với việc nào; lệnh ghi thì máy chủ đã tự có bằng chứng. */
const READS: Readonly<Record<string, Tracked>> = {
  'kiot.sale.search-items': 'product_search', 'kiot.customer.search': 'customer_search', 'kiot.sale.get': 'order_reopen', 'kiot.sale.list': 'order_list',
  'kiot.stock.report': 'report_view', 'kiot.stock.ledger': 'report_view', 'kiot.quy.so': 'report_view', 'kiot.expiring-goods.list': 'report_view', 'kiot.quy.xuat': 'report_export',
};
export const SETTLE_MS = 1200, IDLE_MS = 5000, REPEAT_MS = 60_000, MAX = 20, CAP = 200;
interface Entry { type: Tracked; at: number; ref?: string }
export type Later = (f: () => void, ms: number) => () => void;
const later: Later = (f, ms) => { const h = setTimeout(f, ms); return () => clearTimeout(h); };

/** Khổ màn, như thiết bị OpenPOS ghi. */
export const deviceOf = (width: number): 'mobile' | 'tablet' | 'pc' => (width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'pc');

export function createTracker(o: { device: () => string; now?: () => number; later?: Later }) {
  const now = o.now ?? Date.now, wait = o.later ?? later, seen = new Map<string, number>(), typing = new Map<Tracked, () => void>();
  let buffer: Entry[] = [], stopIdle: (() => void) | null = null, send: KeyedCall | null = null, quay = '', opened = false;
  const flush = () => {
    stopIdle?.(); stopIdle = null;
    if (!buffer.length || !send) return;
    const batch = buffer, t = now(); buffer = [];
    send('kiot.activity.track', { ...(quay ? { quay } : {}), device: o.device(), events: batch.slice(-50).map((e) => ({ type: e.type, ago: Math.min(86_400, Math.max(0, Math.round((t - e.at) / 1000))), ...(e.ref ? { ref: e.ref } : {}) })) }, { key: newId(), timeoutMs: 10_000 })
      .catch(() => { /* nuot-loi: mất vài dòng nhật ký xem không được làm phiền quầy đang bán */ });
  };
  const push = (type: Tracked, ref?: string) => {
    buffer.push({ type, at: now(), ...(ref ? { ref } : {}) });
    if (buffer.length > CAP) buffer.shift();
    if (buffer.length >= MAX) return flush();
    stopIdle?.(); stopIdle = wait(flush, IDLE_MS);
  };
  /** Đọc lại liên tục (tự làm mới, chờ tiền về) chỉ tính một lần. */
  const once = (key: string, type: Tracked, ref?: string) => { const last = seen.get(key), t = now(); seen.set(key, t); if (last === undefined || t - last > REPEAT_MS) push(type, ref); };
  const saw = (id: string, input: Record<string, unknown>) => {
    if (typeof input.quay === 'string' && input.quay) quay = input.quay;
    if (!opened) { opened = true; push('app_open'); }
    const type = READS[id];
    if (!type) return;
    if (type === 'product_search' || type === 'customer_search') { typing.get(type)?.(); typing.set(type, wait(() => { typing.delete(type); push(type); }, SETTLE_MS)); return; }
    const ref = typeof input.sale_id === 'string' ? input.sale_id.slice(0, 60) : undefined;
    once(`${id}:${ref ?? ''}`, type, ref);
  };
  return {
    push, flush,
    /** Bọc hàm gọi: chỉ ghi khi máy chủ đã trả lời được, tức là đã đăng nhập. */
    watch: (call: KeyedCall): KeyedCall => async (id, input, opt) => {
      const r = await call(id, input, opt);
      if (id.startsWith('kiot.') && id !== 'kiot.activity.track') { send = call; try { saw(id, input); } catch { /* nuot-loi: nhật ký xem không được làm hỏng lời gọi */ } }
      return r;
    },
  };
}
export const tracker = createTracker({ device: () => deviceOf(typeof innerWidth === 'number' ? innerWidth : 1280) });
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') tracker.flush(); });
