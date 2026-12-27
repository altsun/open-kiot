// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:52 AM Johnny Chu - Chu Hoàng Anh] P4-2 — Kiot ⇄ Open Kế toán THẬT (bản dựng riêng, máy này): đơn / phiếu trả / ghi nợ tới nơi, mất trả lời thì gửi lại không ghi trùng, truy vết đơn → chứng từ → bút toán.
//   Chỉ cái đứt mạng là dựng: một cầu HTTP chuyển nguyên yêu cầu tới Kế toán thật rồi cắt trả lời.
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, deliveryOf, openShops, pump, q as sqlq, skipWait, type Shop } from '../test/gia-lap/cua-hang.js';

const URL_THAT = process.env.KETOAN_THAT_URL ?? '', KEY = process.env.KETOAN_THAT_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(URL_THAT) || !KEY) throw new Error('Cần KETOAN_THAT_URL=http://127.0.0.1:<cổng> và KETOAN_THAT_KEY; chỉ chạy với bản Kế toán dựng riêng trên máy này');

let env: Awaited<ReturnType<typeof openShops>>;
let shop: Shop;
let bridge: Server, bridgeUrl = '', cut = 0, forwarded = 0;
let deliver: () => Promise<unknown>;

/** Hỏi thẳng Kế toán, không qua mã của Kiot. */
const ask = async (path: string, body?: unknown) => {
  const r = await fetch(`${URL_THAT}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-api-key': KEY, 'content-type': 'application/json', 'idempotency-key': randomBytes(8).toString('hex') }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json() as { data: unknown };
  expect(r.status, JSON.stringify(j)).toBe(200);
  return j.data;
};
interface Row { id: string; docKey: string; version: number; docNo: string; docType: string; status: string; total: number; errorMessage: string | null }
interface Entry { id: string; docNo: string; total: number; status: string; sourceDocumentId: string; isReversal: boolean }
const docsOf = async (ref: string) => (await ask(`/documents?search=${encodeURIComponent(ref)}`) as Row[]).filter((d) => d.docKey === ref);
const entriesOf = async (d: Row) => (await ask(`/ledger/entries?pageSize=50&search=${encodeURIComponent(d.docNo)}`) as Entry[]).filter((e) => e.sourceDocumentId === d.id);
/** Người ở Kế toán duyệt ghi sổ (chế độ mặc định là chờ duyệt). */
const approve = (d: Row) => ask('/documents/post', { ids: [d.id] });
/** Nợ − Có của các tài khoản bắt đầu bằng `account` trong bút toán của chứng từ. */
async function balance(d: Row, account: string): Promise<number> {
  let n = 0;
  for (const e of await entriesOf(d)) for (const l of (await ask(`/ledger/entries/${e.id}`) as { lines: { accountCode: string; debit: number; credit: number }[] }).lines) if (l.accountCode.startsWith(account)) n += l.debit - l.credit;
  return n;
}
const round = async (n = 1) => { for (let i = 0; i < n; i++) { await pump(shop.tenant); await skipWait(shop.tenant); await deliver(); } };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotreal', [1_500_000 + (Date.now() % 9000)], process.env.KETOAN_THAT_CHI_NHANH ?? 'CN01');
  [shop] = env.shops as [Shop];
  bridge = createServer((q, s) => {
    const up = httpRequest(URL_THAT + q.url, { method: q.method, headers: { ...q.headers, host: new URL(URL_THAT).host } }, (r) => {
      forwarded++;
      if (q.method === 'POST' && cut > 0) { cut--; r.resume(); r.on('end', () => s.destroy()); return; }
      s.writeHead(r.statusCode ?? 502, r.headers); r.pipe(s);
    });
    up.on('error', () => s.destroy());
    q.pipe(up);
  });
  await new Promise<void>((r) => bridge.listen(0, '127.0.0.1', r));
  bridgeUrl = `http://127.0.0.1:${(bridge.address() as AddressInfo).port}`;
  await connect(shop.tenant, bridgeUrl, KEY, (await ask('/tenant') as { code: string }).code);
  const { deliverShop } = await import('../src/ke-toan/gui.js');
  deliver = () => deliverShop(shop.tenant);
});
afterAll(async () => { await env?.server.close(); bridge?.closeAllConnections(); bridge?.close(); });

describe('Kiot ⇄ Open Kế toán thật', () => {
  it('đơn tiền mặt: một chứng từ, chờ duyệt rồi lên sổ; truy được đơn → chứng từ → bút toán đúng số tiền', async () => {
    const s = await shop.sell('2');
    await round();
    const docs = await docsOf(s.ref);
    expect(docs).toHaveLength(1);
    const d = docs[0]!;
    expect(d).toMatchObject({ docType: 'sale', version: 1, total: 216000, docNo: s.no, status: 'pending' });
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'pending', next_step: 'lookup' });
    expect(await entriesOf(d)).toEqual([]);
    await approve(d);
    await round();
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'posted', next_step: 'none', sent_count: 1 });
    expect([await balance(d, '111'), await balance(d, '131'), await balance(d, '511'), await balance(d, '3331')]).toEqual([216000, 0, -200000, -16000]);
  });

  // [2026-12-27 03:04 PM Johnny Chu - Chu Hoàng Anh] P4-3Z
  it('dòng thu tiền không lên hoá đơn: cả tiền vào doanh thu, 33311 không phát sinh lúc bán lẫn lúc trả', async () => {
    const taxable = (on: boolean) => sqlq('UPDATE kiot_hang_ban SET gui_thue = $2 WHERE tenant_id = $1', [shop.tenant, on]);
    await taxable(false);
    const s = await shop.sell('2');
    await taxable(true);
    const ret = await shop.giveBack(s.no, '1');
    await round();
    const d = (await docsOf(s.ref))[0]!;
    await approve(d); await round(2);
    const r = (await docsOf(ret))[0]!;
    await approve(r); await round();
    expect([await balance(d, '111'), await balance(d, '511'), await balance(d, '3331')]).toEqual([216000, -216000, 0]);
    expect([await balance(r, '111'), await balance(r, '3331')]).toEqual([-108000, 0]);
  });

  it('mất trả lời sau khi Kế toán đã nhận ⇒ gửi lại không sinh chứng từ hay bút toán thứ hai; gửi lại cả khi đã lên sổ cũng vậy', async () => {
    const s = await shop.sell();
    cut = 2; const before = forwarded;
    await round(2);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'unknown_timeout', sent_count: 2 });
    expect(forwarded - before).toBe(2); // cả hai lần Kế toán đều đã nhận và trả lời
    await round(3);
    const [d, ...more] = await docsOf(s.ref);
    expect(more).toEqual([]);
    await approve(d!); await round();
    const entries = (await entriesOf(d!)).map((e) => e.id);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'posted' });
    await sqlq(`UPDATE kiot_accounting_delivery SET status = 'unknown_timeout', next_step = 'send' WHERE doc_ref = $1`, [s.ref]);
    await round(2);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'posted' });
    expect((await docsOf(s.ref)).map((x) => x.id)).toEqual([d!.id]);
    expect((await entriesOf(d!)).map((e) => e.id)).toEqual(entries);
    expect(await balance(d!, '111')).toBe(108000);
  });

  it('bán ghi nợ: phần nợ nằm ở 131 của khách, tiền mặt chỉ phần đã thu', async () => {
    expect((await env.req('PUT', '/api/v1/kiot/cai-dat/ban-hang', shop.key, { sell_on_credit: true, reason: 'thử tích hợp' })).statusCode).toBe(200);
    const s = await shop.sell('2', { payments: [{ method: 'TM', amount: '100000' }], debt: '116000', partner_name: 'Khách thử', partner_phone: '0909000001' });
    expect(s.status).toBe(201);
    await round();
    const d = (await docsOf(s.ref))[0]!;
    await approve(d); await round();
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'posted' });
    expect([await balance(d, '111'), await balance(d, '131')]).toEqual([100000, 116000]);
  });

  it('phiếu trả tới sau đơn gốc, nối đúng đơn gốc và chi lại tiền', async () => {
    const s = await shop.sell('2');
    const back = await shop.giveBack(s.no, '1');
    await round(3);
    const sale = (await docsOf(s.ref))[0]!, d = (await docsOf(back))[0]!;
    expect(d).toMatchObject({ docType: 'sale_return', total: 108000 });
    await approve(sale); await approve(d); await round();
    expect(await deliveryOf(shop.tenant, back)).toMatchObject({ status: 'posted' });
    expect([await balance(d, '111'), await balance(d, '131')]).toEqual([-108000, 0]);
  });

  it('đổi hàng: đơn mới đối trừ phiếu trả, tiền mặt chỉ phần chênh, 131 của khách về 0', async () => {
    const who = { partner_name: 'Khách đổi', partner_phone: '0909000002' };
    const s = await shop.sell('1', who);
    const x = await shop.exchange(s.no, '1', '3');
    await round(5);
    const docs = [] as Row[];
    for (const ref of [s.ref, x.ret, x.sale]) { const [d] = await docsOf(ref); await approve(d!); docs.push(d!); }
    await round();
    for (const ref of [s.ref, x.ret, x.sale]) expect(await deliveryOf(shop.tenant, ref)).toMatchObject({ status: 'posted' });
    const sum = async (a: string) => { let n = 0; for (const d of docs) n += await balance(d, a); return n; };
    expect([await sum('111'), await sum('131')]).toEqual([324000, 0]);
  });

  it('đơn chờ tiền QR: 131 mở phần QR, tiền về thì phiếu thu đối trừ đúng đơn, 131 về 0', async () => {
    const s = await shop.sellQr('8000');
    await round();
    const d = (await docsOf(s.ref))[0]!;
    await approve(d); await round();
    expect([await balance(d, '111'), await balance(d, '131')]).toEqual([8000, 100000]);
    await shop.qrPaid(s.ref, s.waiting, 'bank', { payment_ref: `FT${Date.now()}` });
    await round(2);
    const ref = s.ref.replace('kiot.sale:', 'kiot.qr_receipt:'), rc = (await docsOf(ref))[0]!;
    expect(rc).toMatchObject({ docType: 'customer_payment', total: 100000, version: 1 });
    await approve(rc); await round();
    expect(await deliveryOf(shop.tenant, ref)).toMatchObject({ status: 'posted' });
    expect((await docsOf(s.ref))[0]).toMatchObject({ version: 1, status: 'posted' });
    expect([await balance(rc, '11'), await balance(d, '131') + await balance(rc, '131')]).toEqual([100000, 0]);
  });

  it('huỷ đơn chờ tiền đã gửi: thành đề xuất huỷ, người ở Kế toán duyệt thì đảo hết bút toán; huỷ lặp và mất trả lời không huỷ hai lần', async () => {
    const s = await shop.sellQr();
    await round();
    const d = (await docsOf(s.ref))[0]!;
    await approve(d); await round();
    expect(await balance(d, '131')).toBe(108000);
    await shop.voidSale(s.ref, 'Khách không chuyển tiền');
    cut = 1;
    await round(3);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'pending', next_step: 'lookup', code: 'CANCEL_PENDING' });
    await approve(d); await round();
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', sent_count: 1 });
    expect((await docsOf(s.ref)).map((x) => x.status)).toEqual(['cancelled']);
    expect([await balance(d, '131'), await balance(d, '511')]).toEqual([0, 0]);
  });

  it('nối qua API, tự kiểm đạt, đối soát ngày khớp từng chứng từ', async () => {
    const api = async (method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => (await env.req(method, '/api/v1/kiot/ke-toan' + path, shop.key, body)).json();
    const joined = await api('PUT', '/ket-noi', { base_url: bridgeUrl, remote_tenant: (await ask('/tenant') as { code: string }).code, api_key: KEY });
    expect(joined.data, JSON.stringify(joined)).toMatchObject({ connected: true, sending: true });
    const check = (await api('POST', '/tu-kiem', {})).data;
    expect(check.checks.filter((c: { level: string }) => c.level !== 'ok')).toEqual([]);
    const lines: string[] = [], [{ code }] = await sqlq<{ code: string }>('SELECT code FROM tenants WHERE id = $1', [shop.tenant]) as [{ code: string }];
    expect(await (await import('../src/ke-toan/lenh-tu-kiem.js')).runSelfCheck(code, (l) => lines.push(l)), lines.join('\n')).toBe(0); // lệnh pnpm kiot:selfcheck
    const [{ d: date }] = await sqlq<{ d: string }>("SELECT to_char(max(business_date), 'YYYY-MM-DD') AS d FROM kiot_sale WHERE tenant_id = $1", [shop.tenant]) as [{ d: string }];
    const r = (await api('GET', `/doi-soat?date=${date}`)).data;
    // bản Kế toán này còn chứng từ của các lượt chạy trước: chỉ loại 'chỉ có ở Kế toán' được phép lệch
    expect(r.differences.filter((x: { result: string }) => x.result !== 'only_in_ledger')).toEqual([]);
    expect(r.counts).toMatchObject({ posted: 10, voided: 1, cancel_waiting: 0, waiting_approval: 0, not_sent: 0, amount_differs: 0 });
    expect([r.posted_sale_total, r.posted_receipt_total]).toEqual([r.sale_total, '100000']);
  });
});
