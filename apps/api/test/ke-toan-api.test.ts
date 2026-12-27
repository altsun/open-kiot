// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:25 PM Johnny Chu - Chu Hoàng Anh] P4-3, P4-4 — API gửi Kế toán, HTTP và PostgreSQL thật, đầu Kế toán GIẢ: nối, gửi lại, tạm dừng, tự kiểm, đối soát; và cả dây chuyền chạy bằng vòng nền thật của server.start().
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const KEY = `kt_khoa_api_${randomBytes(12).toString('hex')}`; // cùng dạng khoá thật: kt_ + 32 ký tự
const ODD = `khoa-dang-khac-${randomBytes(12).toString('hex')}`;
const BASE = 1_700_000 + (Date.now() % 9000) * 3;
const P = '/api/v1/kiot/ke-toan';
let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan, other: FakeKetoan;
let A: Shop, B: Shop, C: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiota', [BASE, BASE + 1, BASE + 2]);
  [A, B, C] = env.shops as [Shop, Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  [fake, other] = [await new FakeKetoan().start(), await new FakeKetoan().start()];
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); await other?.stop(); });
beforeEach(() => { fake.reset(); other.reset(); }); // cửa hàng B nối vào `other`: mỗi đơn vị Kế toán một cửa hàng

const call = async (s: Shop, method: 'GET' | 'POST' | 'PUT', path: string, body?: object, key = s.key) => { const r = await env.req(method, P + path, key, body); return { status: r.statusCode, body: r.body, data: r.json().data }; };
const join = (s: Shop, x: object = {}) => call(s, 'PUT', '/ket-noi', { base_url: fake.url, remote_tenant: 'gia', api_key: KEY, ...x });
const sync = async (s: Shop, n = 1) => { for (let i = 0; i < n; i++) { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); } };
const today = async () => (await q<{ d: string }>(`SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d`))[0]!.d;
const resend = async (s: Shop, ref: string) => (await call(s, 'POST', '/gui-lai', { doc_refs: [ref] })).data.results[0];

describe('nối Kế toán', () => {
  it('chưa nối: xem được trạng thái, tự kiểm và đối soát báo NOT_CONNECTED', async () => {
    expect((await call(A, 'GET', '')).data).toMatchObject({ connected: false, sending: false, base_url: null });
    for (const r of [await call(A, 'POST', '/tu-kiem', {}), await call(A, 'GET', '/doi-soat?date=2026-12-27'), await call(A, 'POST', '/tam-dung', { reason: 'thử' })]) { expect(r.status).toBe(409); expect(r.body).toContain('NOT_CONNECTED'); }
  });
  it('thu ngân không xem, không nối, không gửi lại được', async () => {
    for (const [m, p, b] of [['GET', '', undefined], ['PUT', '/ket-noi', { base_url: fake.url, remote_tenant: 'gia', api_key: KEY }], ['POST', '/gui-lai', { doc_refs: ['kiot.sale:X'] }]] as const) expect((await call(A, m, p, b, A.cashier)).status).toBe(403);
  });
  it('sai đơn vị, thiếu khoá, địa chỉ xấu ⇒ không lưu gì', async () => {
    for (const [x, code] of [[{ remote_tenant: 'khac' }, 'REMOTE_TENANT_MISMATCH'], [{ api_key: undefined }, 'API_KEY_REQUIRED'], [{ base_url: 'http://ke-toan.example.com' }, 'BASE_URL_INSECURE'], [{ base_url: `${fake.url}/api` }, 'BASE_URL_INVALID']] as const) {
      const r = await join(A, x);
      expect(r.status, r.body).toBeGreaterThanOrEqual(400);
      expect(r.body).toContain(code);
    }
    expect((await call(A, 'GET', '')).data.connected).toBe(false);
  });
  it('nối được; khoá không có trong trả lời, nhật ký, bản gửi lặp hay sự kiện', async () => {
    const r = await join(A);
    expect(r.status, r.body).toBe(200);
    expect(r.data).toMatchObject({ connected: true, sending: true, remote_tenant: 'gia', base_url: fake.url });
    const dump = r.body + JSON.stringify([await q('SELECT to_jsonb(t)::text AS t FROM audit_logs t WHERE tenant_id = $1', [A.tenant]), await q('SELECT to_jsonb(t)::text AS t FROM action_requests t WHERE tenant_id = $1', [A.tenant]), await q('SELECT to_jsonb(t)::text AS t FROM event_outbox t WHERE tenant_id = $1', [A.tenant])]);
    expect(dump).toContain('kiot.ke-toan.noi'); // có nhật ký thật để soi
    expect(dump).not.toContain(KEY);
  });
  it('nối hỏng: khoá không có trong trả lời, log hay bất kỳ bảng nào, kể cả khi Kế toán lặp lại nó hoặc người dùng dán nhầm vào ô khác', async () => {
    const logged: string[] = [];
    const spies = [process.stdout, process.stderr].map((o) => vi.spyOn(o, 'write').mockImplementation(((x: unknown) => { logged.push(String(x)); return true; }) as never));
    const replies: string[] = [];
    try {
      const echo = vi.spyOn(fake as unknown as { handle: (q: { headers: Record<string, string> }, s: { writeHead: (n: number, h: object) => void; end: (t: string) => void }) => Promise<void> }, 'handle')
        .mockImplementationOnce(async (q, s) => { s.writeHead(401, { 'content-type': 'application/json' }); s.end(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: `Khoá ${q.headers['x-api-key']} không đúng` } })); });
      replies.push((await join(A)).body);
      expect(echo).toHaveBeenCalledOnce(); expect(replies[0]).toContain('***');
      for (const x of [{ remote_tenant: KEY }, { base_url: `https://${KEY}` , api_key: undefined }, { base_url: `${fake.url}/${KEY}` }, { api_key: [KEY] }, { api_key: KEY.repeat(30) }, { api_key: ODD, remote_tenant: ODD }, { api_key: ODD, base_url: `https://${ODD}` }]) {
        const r = await join(A, x);
        expect(r.status, r.body).toBeGreaterThanOrEqual(400);
        replies.push(r.body);
      }
    } finally { for (const s of spies) s.mockRestore(); }
    for (const t of [...replies, ...logged]) for (const k of [KEY, ODD]) expect(t).not.toContain(k);
    const holding: string[] = [];
    for (const { t } of await q<{ t: string }>(`SELECT quote_ident(table_name) AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`))
      if ((await q(`SELECT 1 FROM ${t} x WHERE to_jsonb(x)::text LIKE ANY ($1) LIMIT 1`, [[`%${KEY}%`, `%${ODD}%`]])).length) holding.push(t);
    expect(holding).toEqual([]);
  });
  it('đổi địa chỉ phải nhập lại khoá: khoá cũ không được gửi tới máy chủ khác', async () => {
    const r = await join(A, { base_url: other.url, api_key: undefined });
    expect(r.body).toContain('API_KEY_REQUIRED');
    expect(other.keys.size).toBe(0);
    expect((await join(A, { api_key: undefined })).status).toBe(200); // cùng địa chỉ thì dùng khoá đang lưu
  });
  it('đã gửi chứng từ thì không đổi sang đơn vị khác', async () => {
    await A.sell(); await sync(A);
    fake.tenant = 'moi';
    expect((await join(A, { remote_tenant: 'moi' })).body).toContain('REMOTE_TENANT_CHANGED');
  });
});

describe('hàng đợi và gửi lại', () => {
  it('bị chặn vì chi nhánh: khai ở Kế toán ⇒ gửi lại đúng bản cũ; sửa chi nhánh ở quầy ⇒ phiên bản mới, bản cũ không đổi', async () => {
    fake.unknownBranch = '00000';
    const [x, y] = [await A.sell(), await A.sell()];
    await sync(A);
    const list = (await call(A, 'GET', '/hang-doi?attention=true')).data.items;
    expect(list.map((r: { doc_no: string }) => r.doc_no)).toEqual([y.no, x.no]);
    expect((await call(A, 'GET', '')).data.queue).toMatchObject({ attention: 2 });
    fake.unknownBranch = '';
    expect(await resend(A, x.ref)).toMatchObject({ result: 'queued', version: 1 });
    await sync(A);
    expect(await deliveryOf(A.tenant, x.ref)).toMatchObject({ status: 'posted', version: 1 });
    await q('UPDATE kiot_quay SET chi_nhanh = $2 WHERE tenant_id = $1', [A.tenant, 'CN02']);
    expect(await resend(A, y.ref)).toMatchObject({ result: 'new_version', version: 2 });
    await sync(A);
    const rows = (await deliveries(A.tenant)).filter((d) => d.doc_ref === y.ref);
    expect(rows.map((d) => [d.version, d.status, d.code, d.payload?.branchCode])).toEqual([[1, 'cancelled', 'SUPERSEDED', '00000'], [2, 'posted', '', 'CN02']]);
    expect(fake.docs.get(y.ref)).toMatchObject({ version: 2, status: 'posted' });
    expect((await call(A, 'GET', '')).data.queue.attention).toBe(0);
  });
  it('từ chối gửi lại: đã ghi sổ, đang giữ, không có trong hàng đợi, của cửa hàng khác', async () => {
    const s = await A.sell(); await sync(A);
    expect(await resend(A, s.ref)).toMatchObject({ result: 'refused', code: 'SETTLED' });
    expect(await resend(A, 'kiot.sale:KHONGCO')).toMatchObject({ result: 'refused', code: 'NOT_IN_QUEUE' });
    expect(await resend(B, s.ref)).toMatchObject({ result: 'refused', code: 'NOT_IN_QUEUE' });
    await q(`UPDATE kiot_accounting_delivery SET ledger = 'hold', status = 'not_configured', next_step = 'none' WHERE doc_ref = $1`, [s.ref]);
    expect(await resend(A, s.ref)).toMatchObject({ result: 'refused', code: 'ON_HOLD' });
  });
  it('đơn đã huỷ: gửi lại chỉ báo huỷ lại, không gửi đơn; bản cũ từng gửi, bản mới chưa gửi vẫn phải báo huỷ', async () => {
    const s = await A.sellQr(); await sync(A);
    await A.voidSale(s.ref); fake.cancelFaults = ['409']; await sync(A);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'rejected_blocked', code: 'CANCEL_PERIOD_LOCKED' });
    const n = fake.posts;
    expect(await resend(A, s.ref)).toMatchObject({ result: 'queued', version: 1 });
    await sync(A);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none' });
    const u = await A.sellQr(); await sync(A); // Kế toán giữ bản 1
    await q(`UPDATE kiot_accounting_delivery SET status = 'accepted_error', next_step = 'none' WHERE doc_ref = $1`, [u.ref]);
    await q('UPDATE kiot_quay SET chi_nhanh = $2 WHERE tenant_id = $1', [A.tenant, 'CN03']);
    expect(await resend(A, u.ref)).toMatchObject({ result: 'new_version', version: 2 });
    await A.voidSale(u.ref); await sync(A, 2);
    expect((await deliveries(A.tenant)).filter((d) => d.doc_ref === u.ref).map((d) => [d.version, d.status, d.sent_count])).toEqual([[1, 'cancelled', 1], [2, 'cancelled', 0]]);
    expect([fake.docs.get(s.ref)?.status, fake.docs.get(u.ref)?.status, fake.posts]).toEqual(['cancelled', 'cancelled', n + 1]);
  });
  it('tạm dừng: đơn vẫn bán, việc chờ; tiếp tục thì gửi', async () => {
    expect((await call(A, 'POST', '/tam-dung', { reason: 'Kế toán khoá sổ' })).data).toMatchObject({ sending: false, pause_reason: 'Kế toán khoá sổ' });
    const s = await A.sell();
    expect(s.status).toBe(201);
    await sync(A);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'queued', sent_count: 0 });
    expect((await call(A, 'POST', '/tiep-tuc', {})).data).toMatchObject({ sending: true, pause_reason: '' });
    await sync(A);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted' });
  });
  it('trang danh sách: không sót, không lặp', async () => {
    const all: string[] = [];
    for (let next: string | null = ''; next !== null;) { const d: { items: { id: string }[]; next_before_id: string | null } = (await call(A, 'GET', `/hang-doi?limit=2${next ? `&before_id=${next}` : ''}`)).data; all.push(...d.items.map((i) => i.id)); next = d.next_before_id; }
    expect(all).toEqual((await deliveries(A.tenant)).map((d) => d.id).reverse());
  });
});

describe('tự kiểm và đối soát', () => {
  it('tự kiểm: đủ mục, đạt; khoá sang đơn vị khác, chi nhánh bị chặn, quầy thiếu chi nhánh ⇒ hỏng đúng mục', async () => {
    await join(B, { base_url: other.url }); await B.sell(); await sync(B);
    const kho = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [B.tenant]))[0]!.kho, house = { code: kho, branchCode: '00000', isActive: true };
    other.lists['/api/v1/warehouses'] = [house, { code: 'KHO-KHAC', branchCode: 'CN9', isActive: true }];
    const run = async () => { const r = (await call(B, 'POST', '/tu-kiem', {})).data; return { ok: r.ok, fail: r.checks.filter((c: { level: string }) => c.level === 'fail').map((c: { code: string }) => c.code), codes: r.checks.map((c: { code: string }) => c.code) }; };
    expect(await run()).toMatchObject({ ok: true, fail: [], codes: ['SENDING', 'TENANT', 'CLOCK', 'READ_DOCUMENTS', 'BRANCH', 'WAREHOUSE', 'CASH_CATALOG', 'PREFLIGHT', 'QUEUE_AGE', 'QUEUE_BLOCKED', 'EVENTS'] });
    other.tenant = 'khac'; other.unknownBranch = '00000';
    expect(await run()).toMatchObject({ ok: false, fail: ['TENANT', 'PREFLIGHT'] });
    await q(`UPDATE kiot_quay SET chi_nhanh = '' WHERE tenant_id = $1`, [B.tenant]);
    expect((await run()).fail).toContain('BRANCH');
    await q(`UPDATE kiot_quay SET chi_nhanh = '00000' WHERE tenant_id = $1`, [B.tenant]);
  });
  it('tự kiểm mã kho: Kế toán không có, ngừng dùng, khác chi nhánh, quầy chưa khai kho, kho tổng còn tồn ⇒ hỏng và nêu tên; khoá thiếu quyền đọc danh mục thì nói rõ', async () => {
    const line = async (code: string) => (await call(B, 'POST', '/tu-kiem', {})).data.checks.find((c: { code: string }) => c.code === code) as { level: string; message: string };
    const kho = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [B.tenant]))[0]!.kho, good = { code: kho, branchCode: '00000', isActive: true };
    const put = (...w: object[]) => { other.lists['/api/v1/warehouses'] = w as Record<string, unknown>[]; };
    put(good);
    expect(await line('WAREHOUSE')).toEqual({ code: 'WAREHOUSE', level: 'ok', message: '1 kho trùng mã và chi nhánh với Kế toán' });
    for (const [w, say] of [[{ ...good, code: kho.toLowerCase() }, `không có kho ${kho} (quầy ${B.quay})`], [{ ...good, isActive: false }, 'đã ngừng dùng'], [{ ...good, branchCode: 'CN7' }, 'thuộc chi nhánh 00000, ở Kế toán thuộc CN7']] as const) {
      put(w);
      expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining(say) });
    }
    put(good);
    await q(`INSERT INTO kiot_stock_balance (tenant_id, kho, item_id, qty_base) VALUES ($1, 'TONG', $2, 5), ($1, 'HETTON', $2, 0)`, [B.tenant, B.item]);
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: 'Kế toán không có kho TONG' });
    put(good, { code: 'TONG', branchCode: 'CN0', isActive: true });
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'ok' });
    await q("UPDATE kiot_quay SET kho = '' WHERE tenant_id = $1", [B.tenant]);
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining(`Quầy ${B.quay} chưa khai kho`) });
    await q('UPDATE kiot_quay SET kho = $2 WHERE tenant_id = $1', [B.tenant, kho]);
    other.lists['/api/v1/branches'] = [{ code: 'CN1', name: 'Một' }, { code: 'cn 2', name: 'Mã có khoảng trắng' }];
    expect(await line('CASH_CATALOG')).toMatchObject({ level: 'warn', message: expect.stringContaining('chi nhánh "cn 2"') });
    other.denied = '/api/v1/warehouses';
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining('catalog:read') });
  });
  it('đối soát ngày thật: khớp; mất một chứng từ ở Kế toán, một đơn không vào hàng đợi ⇒ nêu đúng tên', async () => {
    const s = await B.sell('2'); const back = await B.giveBack(s.no, '1');
    await sync(B, 3);
    const paid = await B.sellQr('8000'), gone = await B.sellQr();
    await B.qrPaid(paid.ref, paid.waiting); await sync(B, 2); await B.voidSale(gone.ref); await sync(B);
    const day = await today(), get = async () => (await call(B, 'GET', `/doi-soat?date=${day}`)).data;
    expect(await get()).toMatchObject({ ok: true, sale_total: '432000', return_total: '108000', posted_sale_total: '432000', posted_return_total: '108000', receipt_total: '100000', posted_receipt_total: '100000', counts: { posted: 5, voided: 1 }, differences: [] });
    const kept = other.docs.get(s.ref)!; other.docs.delete(s.ref);
    const lost = await B.sell(); await q('DELETE FROM event_outbox WHERE subject = $1', [lost.ref]);
    const r = await get();
    expect(r.ok).toBe(false);
    expect(r.differences.map((d: { doc_ref: string; result: string }) => [d.doc_ref, d.result]).sort()).toEqual([[s.ref, 'missing_in_ledger'], [lost.ref, 'not_queued']].sort());
    other.docs.set(s.ref, kept);
    expect(other.docs.has(back)).toBe(true);
  });
});

it('cả dây chuyền bằng vòng nền thật: server.start(), bán, không gọi tay gì ⇒ Kế toán nhận đơn', async () => {
  await join(C);
  await env.server.start({ port: 0, host: '127.0.0.1' } as never);
  const s = await C.sell();
  await vi.waitFor(async () => expect(await deliveryOf(C.tenant, s.ref)).toMatchObject({ status: 'posted' }), { timeout: 30_000, interval: 500 });
  expect(fake.created.get(`${s.ref}@1`)).toBe(1);
});
