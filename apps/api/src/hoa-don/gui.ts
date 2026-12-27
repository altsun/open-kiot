// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — một lượt phát hành: nhận việc → gọi nhà cung cấp NGOÀI giao dịch → chốt. Lần trước chưa rõ kết quả thì tra theo mã giao dịch trước; có rồi thì lấy số đó, không phát hành thêm.
import { eachSite } from '@bizcity/platform/core/events';
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';
import { mayPost } from '../ke-toan/duoc-ghi.js';
import { claim, dueTenants, markIssuing, nextOf, settle, writeLog, type Claimed, type Result } from './ghi.js';
import { inTx } from './ngu-canh.js';
import { defaultProvider, InvoiceRejected, type InvoiceProvider, type ProviderFactory } from './nha-cung-cap.js';
import { issuerOf } from './xem-truoc.js';

const BATCH = 20;
const say = (e: unknown) => (e instanceof Error ? e.message : String(e));
const failure = (e: unknown): Result => (e instanceof InvoiceRejected ? { kind: 'rejected', code: e.code, message: e.message } : { kind: 'unknown', message: say(e) });

/** Lúc sắp phát hành mà cửa hàng đã giao việc cho Kế toán, tắt hoá đơn, hoặc quầy không còn ghi sổ ở Kiot thì dừng: hai nơi không cùng phát hành một đơn. */
const stopReason = (tenantId: string, c: Claimed): Promise<Result | null> => inTx(async (tx) => {
  const issuer = await issuerOf(tx, tenantId);
  if (issuer === 'accounting') return { kind: 'stopped', state: c.adjusts ? 'issue_error' : 'accounting', message: 'Cửa hàng đã giao Kế toán phát hành hoá đơn' };
  if (issuer !== 'kiot') return { kind: 'stopped', state: 'issue_error', message: 'Cửa hàng đã tắt phát hành hoá đơn' };
  if (!(await mayPost(tx, tenantId, { quayId: c.quay_id }))) return { kind: 'stopped', state: 'issue_error', message: 'Quầy không ghi sổ ở Kiot lúc này' };
  return null;
});

async function issueStep(tenantId: string, c: Claimed, p: InvoiceProvider): Promise<{ step: 'lookup' | 'issue'; r: Result } | null> {
  if (c.uncertain) {
    try {
      const inv = await p.find(c.txn_id);
      if (inv) return { step: 'lookup', r: { kind: 'issued', inv } };
    } catch (e) { return { step: 'lookup', r: { kind: 'unknown', message: say(e) } }; }
  }
  const stop = await stopReason(tenantId, c);
  if (stop) return { step: 'issue', r: stop };
  if (!(await inTx((tx) => markIssuing(tx, c)))) return null;
  try {
    return { step: 'issue', r: { kind: 'issued', inv: await p.issue({ txnId: c.txn_id, docNo: c.doc_no, buyer: c.buyer, lines: c.lines, net: c.net, tax: c.tax, gross: c.gross, ...(c.adjusts ? { adjusts: c.adjusts } : {}) }) } };
  } catch (e) { return { step: 'issue', r: failure(e) }; }
}

async function runOne(tenantId: string, p: InvoiceProvider): Promise<boolean> {
  const c = await inTx((tx) => claim(tx, tenantId));
  if (!c) return false;
  const done = c.next_step === 'cqt'
    ? { step: 'cqt' as const, r: await p.sendTax(c.txn_id).then((): Result => ({ kind: 'tax_accepted' }), failure) }
    : await issueStep(tenantId, c, p);
  if (!done) return true;
  const n = nextOf(c, done.r);
  await inTx(async (tx) => {
    if (await settle(tx, c, n)) await writeLog(tx, tenantId, c.id, { step: done.step, outcome: done.r.kind, code: n.code ?? '', message: n.message || (n.inv?.invoiceNo ?? '') });
  });
  return true;
}

/** Xử lý các hoá đơn đến hạn của một cửa hàng, cũ trước. Trả số lượt đã chạy. */
export function issueDue(tenantId: string, makeProvider: ProviderFactory = defaultProvider): Promise<number> {
  const siteId = currentRequest()?.siteId, id = `kiot-hoa-don-${tenantId}-${Date.now()}`;
  return withRequestContext({ requestId: id, correlationId: id, tenantId, ...(siteId ? { siteId } : {}) }, async () => {
    const p = makeProvider(tenantId);
    let n = 0;
    while (p && n < BATCH && await runOne(tenantId, p)) n++;
    return n;
  });
}

/** Vòng nền của runner lõi (server.ts › loops). Cửa hàng này hỏng không chặn cửa hàng khác. */
export const einvoiceLoop = {
  name: 'kiot.einvoice',
  everyMs: 3_000,
  run: (onSiteError: (siteId: string, err: unknown) => void): Promise<void> => eachSite(async () => {
    const errors: unknown[] = [];
    await Promise.all((await inTx((tx) => dueTenants(tx))).slice(0, 5).map((t) => issueDue(t).catch((e: unknown) => { errors.push(e); })));
    if (errors.length) throw errors[0];
  }, onSiteError),
};
