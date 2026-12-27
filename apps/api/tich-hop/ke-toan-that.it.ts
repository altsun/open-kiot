// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:52 AM Johnny Chu - Chu Hoàng Anh] P4-2 — Kiot ⇄ Open Kế toán THẬT (bản dựng riêng, máy này): đơn / phiếu trả / ghi nợ tới nơi, mất trả lời thì gửi lại không ghi trùng, truy vết đơn → chứng từ → bút toán.
//   Chỉ cái đứt mạng là dựng: một cầu HTTP chuyển nguyên yêu cầu tới Kế toán thật rồi cắt trả lời.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, deliveries, deliveryOf, openShops, pump, q as sqlq, skipWait, type Shop } from '../test/gia-lap/cua-hang.js';
import { approve, ask, balance, docsOf, entriesOf, KEY, openBridge, type Row } from './khung-that.js';

let env: Awaited<ReturnType<typeof openShops>>;
let shop: Shop;
let bridge: Awaited<ReturnType<typeof openBridge>>;
let deliver: () => Promise<unknown>;

const round = async (n = 1) => { for (let i = 0; i < n; i++) { await pump(shop.tenant); await skipWait(shop.tenant); await deliver(); } };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotreal', [1_500_000 + (Date.now() % 9000)], process.env.KETOAN_THAT_CHI_NHANH ?? 'CN01');
  [shop] = env.shops as [Shop];
  bridge = await openBridge();
  await connect(shop.tenant, bridge.url, KEY, (await ask('/tenant') as { code: string }).code);
  const { deliverShop } = await import('../src/ke-toan/gui.js');
  deliver = () => deliverShop(shop.tenant);
});
afterAll(async () => { await env?.server.close(); bridge?.close(); });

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

  // [2026-12-27 02:59 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — chuyển bill Z sau khi đơn đã vào sổ
  it('quà chuyển sang bill Z sau khi đơn đã vào sổ: Kế toán nhận bản 2 của cùng chứng từ, đảo bút toán cũ rồi ghi lại, số dư như cũ', async () => {
    const s = await shop.sell('1', { lines: [{ line_key: '1', item_id: shop.item, qty: '1' }, { line_key: 'q', item_id: shop.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' }], payments: [{ method: 'TM', amount: '108000' }] });
    await round();
    await approve((await docsOf(s.ref))[0]!); await round();
    const d = (await docsOf(s.ref))[0]!, all = async (x: Row) => [await balance(x, '111'), await balance(x, '511'), await balance(x, '3331')];
    expect(d).toMatchObject({ version: 1, status: 'posted' });
    const before = await all(d);
    expect(before).toEqual([108000, -100000, -8000]);
    const z = await env.req('POST', `/api/v1/kiot/ban-hang/${s.ref}/dong/q/bill-z`, shop.key, {});
    expect(z.statusCode, z.body).toBeLessThan(300);
    await round();
    await approve((await docsOf(s.ref))[0]!); await round();
    const now = await docsOf(s.ref);
    expect(now.map((x) => [x.id, x.version, x.status])).toEqual([[d.id, 2, 'posted']]);
    expect(await all(now[0]!)).toEqual(before);
    expect((await deliveries(shop.tenant)).filter((x) => x.doc_ref === s.ref).map((x) => [x.version, x.status, x.code])).toEqual([[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']]);
  });

  it('mất trả lời sau khi Kế toán đã nhận ⇒ gửi lại không sinh chứng từ hay bút toán thứ hai; gửi lại cả khi đã lên sổ cũng vậy', async () => {
    const s = await shop.sell();
    bridge.cut = 2; const before = bridge.forwarded;
    await round(2);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'unknown_timeout', sent_count: 2 });
    expect(bridge.forwarded - before).toBe(2); // cả hai lần Kế toán đều đã nhận và trả lời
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
    bridge.cut = 1;
    await round(3);
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'pending', next_step: 'lookup', code: 'CANCEL_PENDING' });
    await approve(d); await round();
    expect(await deliveryOf(shop.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', sent_count: 1 });
    expect((await docsOf(s.ref)).map((x) => x.status)).toEqual(['cancelled']);
    expect([await balance(d, '131'), await balance(d, '511')]).toEqual([0, 0]);
  });

  it('nối qua API, tự kiểm đạt, đối soát ngày khớp từng chứng từ', async () => {
    const api = async (method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => (await env.req(method, '/api/v1/kiot/ke-toan' + path, shop.key, body)).json();
    const joined = await api('PUT', '/ket-noi', { base_url: bridge.url, remote_tenant: (await ask('/tenant') as { code: string }).code, api_key: KEY });
    expect(joined.data, JSON.stringify(joined)).toMatchObject({ connected: true, sending: true });
    const check = (await api('POST', '/tu-kiem', {})).data;
    expect(check.checks.filter((c: { level: string }) => c.level !== 'ok')).toEqual([]);
    const lines: string[] = [], [{ code }] = await sqlq<{ code: string }>('SELECT code FROM tenants WHERE id = $1', [shop.tenant]) as [{ code: string }];
    expect(await (await import('../src/ke-toan/lenh-tu-kiem.js')).runSelfCheck(code, (l) => lines.push(l)), lines.join('\n')).toBe(0); // lệnh pnpm kiot:selfcheck
    const [{ d: date }] = await sqlq<{ d: string }>("SELECT to_char(max(business_date), 'YYYY-MM-DD') AS d FROM kiot_sale WHERE tenant_id = $1", [shop.tenant]) as [{ d: string }];
    const r = (await api('GET', `/doi-soat?date=${date}`)).data;
    // bản Kế toán này còn chứng từ của các lượt chạy trước: chỉ loại 'chỉ có ở Kế toán' được phép lệch
    expect(r.differences.filter((x: { result: string }) => x.result !== 'only_in_ledger')).toEqual([]);
    expect(r.counts).toMatchObject({ posted: 13, voided: 1, cancel_waiting: 0, waiting_approval: 0, not_sent: 0, amount_differs: 0 });
    expect([r.posted_sale_total, r.posted_receipt_total]).toEqual([r.sale_total, '100000']);
  });
});
