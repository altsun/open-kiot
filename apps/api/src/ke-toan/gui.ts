// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:33 AM Johnny Chu - Chu Hoàng Anh] P4-2 — một lượt giao của một cửa hàng: nhận việc → kiểm trạng thái cắt chuyển LÚC GỬI, ánh xạ, đóng băng nội dung → gọi mạng NGOÀI giao dịch → chốt.
//   Bán hàng không bao giờ chờ đoạn này: Kế toán tắt thì hàng đợi dài ra, đơn vẫn 201.
import { db } from '@bizcity/platform/db/client';
import { eachSite } from '@bizcity/platform/core/events';
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';
import type { Tx } from '../ban-hang/nap.js';
import type { AccountingPort, LedgerDocument } from './port.js';
import { acrossShops, DUE_WORK } from '../moi-cua-hang.js';
import { KetoanApiAdapter } from './http.js';
import { mayPost } from './duoc-ghi.js';
import { LedgerBlockedError } from './loi.js';
import { assertSendable } from './kiem-truoc.js';
import { documentHash } from './so.js';
import { loadDocument } from './nap-chung-tu.js';
import { BREAKER_THRESHOLD, pauseShop, readApiKey, recordShopCall, shopConnection } from './ket-noi.js';
import { claim, dueShops, holdBack, markSending, settleDelivery, type ClaimedDelivery } from './hang-doi.js';
import { settleCancel, withdrawIfVoided } from './huy.js';
import { settle, type DeliveryOutcome, type Settlement } from './trang-thai.js';

export const SEND_BATCH = 100; // ADR-0008 §2 (cửa nạp nhận tối đa 200)
const LOOKUP_BATCH = 50;
const CANCEL_BATCH = 20;
const SYSTEM = 'system:kiot.accounting-delivery';

export type PortFactory = (c: { baseUrl: string; apiKey: string }) => AccountingPort;
const httpPort: PortFactory = (c) => new KetoanApiAdapter(c);
export interface RunResult { sent: number; looked: number; cancelled: number; blocked: number; held: number; lost: number }

const inTx = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => db.transaction().execute((trx) => fn(trx as unknown as Tx));
const blocked = (e: LedgerBlockedError): Settlement => ({ status: 'rejected_blocked', next: 'none', backoff: false, pauseShop: false, shopFailure: false, code: e.code, message: e.message });

/** Chuẩn bị một chứng từ trong giao dịch riêng. null = không gửi (đã chốt hoặc mất việc). */
function prepare(tenantId: string, c: ClaimedDelivery, out: RunResult): Promise<LedgerDocument | null> {
  return inTx(async (tx) => {
    try {
      if (await withdrawIfVoided(tx, tenantId, c)) return null;
      const m = await loadDocument(tx, tenantId, { docRef: c.doc_ref, docType: c.doc_type, version: c.version, sourceVersion: c.source_version });
      if (!(await mayPost(tx, tenantId, m.scope))) { await holdBack(tx, tenantId, c, 'CUTOVER_NO_POST'); out.held++; return null; }
      // đã gửi rồi thì gửi lại đúng bản đã đóng băng, dù danh mục / chi nhánh đã đổi
      const doc = c.sent_count > 0 && c.payload ? c.payload : m.doc;
      const hash = documentHash(doc);
      if (doc === m.doc) assertSendable(doc, m);
      if (!(await markSending(tx, c, doc, hash))) { out.lost++; return null; }
      return doc;
    } catch (e) {
      if (!(e instanceof LedgerBlockedError)) throw e;
      await settleDelivery(tx, tenantId, c, blocked(e));
      out.blocked++;
      return null;
    }
  });
}

async function finish(tenantId: string, rows: readonly ClaimedDelivery[], results: ReadonlyMap<string, DeliveryOutcome>, out: RunResult): Promise<void> {
  await inTx(async (tx) => {
    let failed = false, pause: Settlement | undefined;
    for (const c of rows) {
      const o = results.get(c.doc_ref) ?? ({ kind: 'network', sent: true, call: 'submit', message: 'Thiếu kết quả' } as const);
      const s = c.cancelling || o.kind === 'cancel' ? settleCancel(c.status, c.attempts, o) : settle(c.status, o);
      failed ||= s.shopFailure;
      if (s.pauseShop) pause ??= s;
      if (!(await settleDelivery(tx, tenantId, c, { ...s, ...('intakeId' in o && o.intakeId ? { intakeId: o.intakeId } : {}) }))) out.lost++;
    }
    if (pause) await pauseShop(tx, tenantId, `${pause.code}: ${pause.message}`, SYSTEM);
    else await recordShopCall(tx, tenantId, !failed);
  });
}

/** Chuẩn bị hỏng vì lỗi máy (không phải lỗi chứng từ): hẹn lại riêng chứng từ đó. */
const prepareFailed = (tenantId: string, c: ClaimedDelivery) => inTx((tx) => settleDelivery(tx, tenantId, c,
  { status: c.sent_count > 0 ? 'unknown_timeout' : 'rejected_retryable', next: 'send', backoff: true, pauseShop: false, shopFailure: false, code: 'PREPARE_FAILED', message: 'Kiot chưa chuẩn bị được chứng từ' }));

/** Nhận việc của một bước, đọc lại trạng thái cửa hàng trước mỗi bước: bước trước vừa làm ngắt mạch / tạm dừng thì thôi. */
function take(tenantId: string, step: 'send' | 'cancel' | 'lookup', limit: number, makePort: PortFactory): Promise<{ port: AccountingPort; rows: ClaimedDelivery[] } | null> {
  return inTx(async (tx) => {
    const shop = await shopConnection(tx, tenantId);
    if (!shop?.ready) return null;
    // kho bí mật không mở được (thiếu / đổi BIZCITY_SECRETS_KEY): dừng cửa hàng kèm lý do thay vì lỗi lặp mỗi vòng
    let apiKey: string | null;
    try { apiKey = await readApiKey(tx, tenantId); } catch (e) {
      if ((e as { code?: string }).code !== 'NOT_READY') throw e;
      await pauseShop(tx, tenantId, 'SECRETS_KEY: kho bí mật chưa mở được khoá API', SYSTEM);
      return null;
    }
    if (!apiKey) { await pauseShop(tx, tenantId, 'NO_API_KEY: chưa có khoá API', SYSTEM); return null; }
    // mạch vừa mở lại: thử một việc trước (việc nào cũng được — chỉ còn việc tra thì vẫn phải thử)
    const rows = await claim(tx, tenantId, step, shop.failures >= BREAKER_THRESHOLD ? 1 : limit);
    return rows.length ? { port: makePort({ baseUrl: shop.base_url, apiKey }), rows } : null;
  });
}

async function runInTenant(tenantId: string, makePort: PortFactory): Promise<RunResult> {
  const out: RunResult = { sent: 0, looked: 0, cancelled: 0, blocked: 0, held: 0, lost: 0 };
  const send = await take(tenantId, 'send', SEND_BATCH, makePort);
  const ready: { c: ClaimedDelivery; doc: LedgerDocument }[] = [];
  let bug: unknown;
  for (const c of send?.rows ?? []) {
    try { const doc = await prepare(tenantId, c, out); if (doc) ready.push({ c, doc }); } catch (e) { bug ??= e; await prepareFailed(tenantId, c); }
  }
  if (send && ready.length) { await finish(tenantId, ready.map((r) => r.c), await send.port.submit(ready.map((r) => r.doc)), out); out.sent = ready.length; }
  const cancel = await take(tenantId, 'cancel', CANCEL_BATCH, makePort);
  if (cancel) {
    await finish(tenantId, cancel.rows, await cancel.port.cancel(cancel.rows.map((c) => ({ docKey: c.doc_ref, reason: c.cancel_reason }))), out);
    out.cancelled = cancel.rows.length;
  }
  const look = await take(tenantId, 'lookup', LOOKUP_BATCH, makePort);
  if (look) {
    await finish(tenantId, look.rows, await look.port.status(look.rows.map((c) => ({ docKey: c.doc_ref, version: c.cancelling ? 1 : c.version }))), out); // đang huỷ: bản nào ở Kế toán cũng là bản cần huỷ
    out.looked = look.rows.length;
  }
  if (bug) throw bug; // vòng nền ghi log; việc đã được hẹn lại
  return out;
}

/** Một lượt giao cho một cửa hàng, trong ngữ cảnh RLS của cửa hàng đó. */
export function deliverShop(tenantId: string, makePort: PortFactory = httpPort): Promise<RunResult> {
  const siteId = currentRequest()?.siteId;
  const id = `kiot-giao-${tenantId}-${Date.now()}`;
  return withRequestContext({ requestId: id, correlationId: id, tenantId, ...(siteId ? { siteId } : {}) }, () => runInTenant(tenantId, makePort));
}

/** Vòng nền của runner lõi (server.ts › loops). Cửa hàng này hỏng không chặn cửa hàng khác. */
export const accountingLoop = {
  name: 'kiot.accounting-delivery',
  everyMs: 3_000,
  run: (onSiteError: (siteId: string, err: unknown) => void): Promise<void> => eachSite(async () => {
    // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tìm cửa hàng có chứng từ chờ
    const shops = await acrossShops(DUE_WORK, (tx) => dueShops(tx));
    const errors: unknown[] = [];
    await Promise.all(shops.slice(0, 5).map((t) => deliverShop(t).catch((e: unknown) => { errors.push(e); })));
    if (errors.length) throw errors[0];
  }, onSiteError),
};
