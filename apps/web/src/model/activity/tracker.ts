// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:07 PM Johnny Chu - Chu Hoàng Anh] P5-NK — MODEL ghi việc chỉ xem (tìm hàng, tìm khách, mở lại đơn, in, xem báo cáo) rồi gửi theo lô lúc rảnh. ADAPT open-pos@104b3075:assets/js/pos-activity-beacon.js: gộp một mạch gõ thành một lần tìm; hỏng thì bỏ, không bao giờ làm hỏng việc bán.
import { newId, type KeyedCall } from '../http';

export type Tracked = 'app_open' | 'product_search' | 'customer_search' | 'order_reopen' | 'order_print' | 'order_list' | 'report_view' | 'report_export' | 'overview_view' | 'stock_max_export' | 'signed_out';
/** Hàm đọc nào của máy chủ ứng với việc nào; lệnh ghi thì máy chủ đã tự có bằng chứng. */
const READS: Readonly<Record<string, Tracked>> = {
  'kiot.sale.search-items': 'product_search', 'kiot.customer.search': 'customer_search', 'kiot.sale.get': 'order_reopen', 'kiot.sale.list': 'order_list',
  'kiot.stock.report': 'report_view', 'kiot.stock.ledger': 'report_view', 'kiot.quy.so': 'report_view', 'kiot.expiring-goods.list': 'report_view', 'kiot.quy.xuat': 'report_export', 'kiot.report.overview': 'overview_view',
};
export const SETTLE_MS = 1200, IDLE_MS = 5000, REPEAT_MS = 60_000, MAX = 20, CAP = 200;
// [2026-12-27 11:08 PM Johnny Chu - Chu Hoàng Anh] P5-DAYRA — bị đưa về màn đăng nhập thì giữ lại lý do, đăng nhập lại được mới gửi (open-pos@104b3075:include/class-tmdpos-init.php:665-733; hệ cũ mở một cổng không cần đăng nhập). Để ở localStorage vì người ta thường tải lại trang.
const EXPELLED_KEY = 'kiot:bi-day-ra', DAY_MS = 86_400_000;
export interface Expelled { at: number; ref: string; quay: string }
export interface ExpelledBox { get: () => Expelled | null; set: (x: Expelled | null) => void }
const box: ExpelledBox = {
  get: () => { try { const x = JSON.parse(localStorage.getItem(EXPELLED_KEY) ?? 'null') as Expelled | null; return x && typeof x.at === 'number' && typeof x.ref === 'string' ? x : null; } catch { return null; } },
  set: (x) => { try { if (x) localStorage.setItem(EXPELLED_KEY, JSON.stringify(x)); else localStorage.removeItem(EXPELLED_KEY); } catch { /* nuot-loi: trình duyệt không cho lưu thì mất một dòng nhật ký */ } },
};
interface Entry { type: Tracked; at: number; ref?: string }
export type Later = (f: () => void, ms: number) => () => void;
const later: Later = (f, ms) => { const h = setTimeout(f, ms); return () => clearTimeout(h); };

/** Khổ màn, như thiết bị OpenPOS ghi. */
export const deviceOf = (width: number): 'mobile' | 'tablet' | 'pc' => (width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'pc');

export function createTracker(o: { device: () => string; now?: () => number; later?: Later; expelled?: ExpelledBox }) {
  const now = o.now ?? Date.now, wait = o.later ?? later, kept = o.expelled ?? box, seen = new Map<string, number>(), typing = new Map<Tracked, () => void>();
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
  /** Lần gọi đầu thành công sau khi mở trang hay đăng nhập lại: gửi lý do lần bị đẩy ra trước đó. Quá một ngày thì bỏ, vì máy chủ chỉ nhận giờ trong một ngày. */
  const report = () => {
    const x = kept.get();
    if (!x) return;
    kept.set(null);
    if (x.quay && !quay) quay = x.quay;
    if (now() - x.at < DAY_MS) { push('signed_out', x.ref); buffer.at(-1)!.at = x.at; }
  };
  return {
    push, flush,
    /** Bị đưa về màn đăng nhập. Ngừng gửi cho tới khi có lần gọi thành công; lý do đầu tiên là lý do thật nên không ghi đè. */
    expelled: (reason: string, action: string) => { send = null; if (!kept.get()) kept.set({ at: now(), ref: `${reason} ${action}`.slice(0, 60), quay }); },
    /** Bọc hàm gọi: chỉ ghi khi máy chủ đã trả lời được, tức là đã đăng nhập. */
    watch: (call: KeyedCall): KeyedCall => async (id, input, opt) => {
      const r = await call(id, input, opt);
      if (id.startsWith('kiot.') && id !== 'kiot.activity.track') { const first = !send; send = call; try { if (first) report(); saw(id, input); } catch { /* nuot-loi: nhật ký xem không được làm hỏng lời gọi */ } }
      return r;
    },
  };
}
export const tracker = createTracker({ device: () => deviceOf(typeof innerWidth === 'number' ? innerWidth : 1280) });
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') tracker.flush(); });
