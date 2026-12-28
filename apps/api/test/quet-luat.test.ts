// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:36 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — luật chung của lệnh bán: khoá chống trùng theo nội dung, hàng chưa khai thuế; và quầy vẫn làm đủ việc khi Kế toán tắt hẳn. Kế toán là bản GIẢ; API và PostgreSQL thử là thật.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { deliveries, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const T = 1_560_000 + (Date.now() % 9000);
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, fake: FakeKetoan;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const goi = (method: 'GET' | 'POST' | 'PUT', path: string, body?: object, khoa?: string) => env.server.app.inject({ method, url: `/api/v1${path}`, ...(body ? { payload: body } : {}), headers: { 'x-api-key': A.key, ...(method === 'GET' ? {} : { 'idempotency-key': khoa ?? `quet-${randomBytes(8).toString('hex')}` }) } });
const don = (qty = '1', item = A.item) => ({ quay: A.quay, lines: [{ line_key: '1', item_id: item, qty }], payments: [{ method: 'TM', amount: String(108000 * Number(qty)) }] });
const soDon = async () => (await q<{ n: number }>('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A.tenant]))[0]!.n;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotq', [T]); A = env.shops[0]!;
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });

describe('P5-QUET lệnh bán', () => {
  it('cùng khoá, cùng nội dung dù đổi thứ tự trường: đúng một đơn, trả lại biên nhận cũ; cùng khoá khác nội dung thì từ chối, không ghi đơn', async () => {
    const khoa = `quet-${randomBytes(8).toString('hex')}`, n = await soDon(), x = don();
    const a = await goi('POST', '/kiot/ban-hang', x, khoa), b = await goi('POST', '/kiot/ban-hang', { payments: x.payments, lines: [{ qty: '1', item_id: A.item, line_key: '1' }], quay: x.quay }, khoa);
    expect([a.statusCode, b.json().data.sale_no]).toEqual([201, a.json().data.sale_no]);
    const c = await goi('POST', '/kiot/ban-hang', don('2'), khoa);
    expect([c.statusCode, c.json().error.code, await soDon()]).toEqual([409, 'IDEMPOTENCY_CONFLICT', n + 1]);
  });
  it('hàng chưa khai thuế suất: không bán được, báo đúng dòng hàng đó; khai thuế xong thì bán được', async () => {
    const ma = `CT${randomBytes(3).toString('hex').toUpperCase()}`, i = (await goi('POST', '/catalog/item', { code: ma, name: 'Hàng chưa khai', uom: 'Chai' })).json().data, id = String(i.item_id ?? i.id);
    await goi('POST', '/kiot/gia', { item_id: id, unit: 'Chai', kho: '', gia: '108000' });
    const kho = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [A.tenant]))[0]!.kho, n = await soDon();
    await goi('POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: id, counted: '5' }] });
    const r = await goi('POST', '/kiot/ban-hang', don('1', id));
    expect([r.statusCode, r.json().error.details]).toEqual([400, expect.objectContaining({ code: 'ITEM_NOT_SELLABLE', line_key: '1' })]);
    expect(await soDon()).toBe(n);
    await goi('POST', '/kiot/hang-ban', { item_id: id, tax_code: 'R08' });
    expect((await goi('POST', '/kiot/ban-hang', don('1', id))).statusCode).toBe(201);
  });
});

describe('P5-QUET Kế toán tắt', () => {
  it('Kế toán tắt hẳn: mở ca, bán, trả, đổi, huỷ đơn chờ tiền, ghi quỹ, xuất kho, xem đơn, chốt ca đều chạy; bật lại thì chứng từ tự đi, mỗi phiếu một lần', async () => {
    const noi = await goi('PUT', '/kiot/ke-toan/ket-noi', { base_url: fake.url, remote_tenant: 'gia', api_key: `kt_${randomBytes(12).toString('hex')}` });
    expect(noi.statusCode, noi.body).toBe(200);
    const cong = Number(new URL(fake.url).port);
    await fake.stop();
    const gui = async () => { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); };
    const ca = await goi('POST', '/kiot/ca/mo', { quay: A.quay, opening_cash: '500000' });
    expect(ca.statusCode, ca.body).toBe(201);
    const s = await A.sell('3'); await gui();
    const bo = await A.sellQr(), tra = await A.giveBack(s.no, '1'); await A.voidSale(bo.ref, 'Khách đổi ý');
    const doi = await A.exchange(s.no, '1', '2'); await gui();
    for (const p of [`/kiot/ban-hang?quay=${A.quay}`, '/kiot/tra-hang?from=2026-01-01&to=2026-01-02', '/kiot/ke-toan']) { const r = await goi('GET', p); expect([p, r.statusCode]).toEqual([p, 200]); }
    const kho = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [A.tenant]))[0]!.kho;
    const ghi = await goi('POST', '/kiot/quy/khoan', { chi_nhanh: '00000', entry_type: 'other_in', amount: '50000' }), xuat = await goi('POST', '/kiot/xuat-dieu-chinh', { kho, lines: [{ line_key: '1', item_id: A.item, qty: '1' }] });
    expect([ghi.statusCode, xuat.statusCode, ghi.body.slice(0, 300), xuat.body.slice(0, 300)]).toEqual([201, 201, expect.any(String), expect.any(String)]);
    const x = (await goi('GET', `/kiot/ca?quay=${A.quay}`)).json().data, chot = await goi('POST', '/kiot/ca/chot', { ca_id: x.ca_id, counted_cash: x.expected_cash });
    expect(chot.statusCode, chot.body).toBeLessThan(300);
    const cho = (await deliveries(A.tenant)).filter((d) => [s.ref, tra, doi.ret, doi.sale].includes(d.doc_ref));
    expect([cho.length, cho.every((d) => d.status !== 'posted')]).toEqual([4, true]);
    await new Promise<void>((ok) => { (fake as unknown as { server: { listen: (p: number, h: string, f: () => void) => void } }).server.listen(cong, '127.0.0.1', ok); });
    for (let i = 0; i < 4; i++) await gui();
    const phieu = [s.ref, tra, doi.ret, doi.sale].sort(), sau = (await deliveries(A.tenant)).filter((d) => phieu.includes(d.doc_ref));
    expect(sau.map((d) => [d.doc_ref, d.status]).sort()).toEqual(phieu.map((x) => [x, 'posted']));
    expect([...fake.docs.keys()].filter((x) => phieu.includes(x)).sort()).toEqual(phieu);
  });
});
