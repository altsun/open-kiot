// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:37 PM Johnny Chu - Chu Hoàng Anh] P4-3, P4-4 — màn quản trị gửi Kế toán (metadata, danh sách, lọc, nút theo quyền, gửi lại một dòng) và lệnh kiot:selfcheck; đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const KEY = `kt_khoa_man_${randomBytes(12).toString('hex')}`;
const BASE = 1_760_000 + (Date.now() % 9000) * 3;
const QUEUE = '/api/v1/kiot/chung-tu-ke-toan', SHOP = '/api/v1/kiot/ket-noi-ke-toan';
let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan, other: FakeKetoan, A: Shop, B: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotm', [BASE, BASE + 1]);
  [A, B] = env.shops as [Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  [fake, other] = [await new FakeKetoan().start(), await new FakeKetoan().start()];
  await connect(A.tenant, fake.url, KEY); await connect(B.tenant, other.url, KEY);
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); await other?.stop(); });

const call = async (key: string, method: 'GET' | 'POST', path: string, body?: object) => { const r = await env.req(method, path, key, body); return { status: r.statusCode, body: r.body, data: r.json().data }; };
const sync = async (s: Shop) => { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); };
interface Meta { key: string; actions: { id: string }[]; list: { columns: { name: string }[] } }
const screens = async (key: string): Promise<Meta[]> => { const r = await call(key, 'GET', '/api/v1/meta/screens'); expect(r.status, r.body).toBe(200); return r.data.screens; };

describe('màn Gửi Kế toán', () => {
  let good: Awaited<ReturnType<Shop['sell']>>, bad: Awaited<ReturnType<Shop['sell']>>, foreign: Awaited<ReturnType<Shop['sell']>>;
  beforeAll(async () => {
    good = await A.sell(); await sync(A);
    fake.unknownBranch = '00000'; bad = await A.sell(); await sync(A); fake.unknownBranch = '';
    foreign = await B.sell(); await sync(B);
  });
  const rows = async (query = '', key = A.key) => (await call(key, 'GET', `${QUEUE}${query}`)).data.data;

  it('danh sách có số đơn, trạng thái, lý do; lọc trạng thái; không có đơn của cửa hàng khác; không lộ nội dung chứng từ', async () => {
    const all = await rows();
    expect(all.map((r: { name: string }) => r.name)).toEqual([bad.no, good.no]); // việc cần người đứng đầu
    expect(JSON.stringify(all)).not.toContain(foreign.ref);
    expect(JSON.stringify(all)).not.toContain('payload');
    const seen = (await call(A.key, 'GET', `${QUEUE}/${all[0].id}`)).data;
    expect(seen.business_date).toBe(all[0].business_date);
    const stuck = await rows('?f.status.in=rejected_blocked,accepted_error');
    expect(stuck).toHaveLength(1);
    expect(stuck[0]).toMatchObject({ name: bad.no, doc_type: 'sale', status: 'rejected_blocked' });
    expect(stuck[0].message).not.toBe('');
  });
  it('gửi lại một dòng: vào lại hàng đợi rồi ghi sổ; dòng đã ghi sổ báo lý do; dòng của cửa hàng khác không thấy; thu ngân bị chặn', async () => {
    const idOf = async (s: Shop, ref: string) => (await deliveryOf(s.tenant, ref))!.id;
    const press = async (key: string, id: string) => call(key, 'POST', `/api/v1/kiot/ke-toan/hang-doi/${id}/gui-lai`, {});
    expect((await press(A.cashier, await idOf(A, bad.ref))).status).toBe(403);
    expect((await press(A.key, await idOf(B, foreign.ref))).status).toBe(404);
    expect((await press(A.key, await idOf(A, bad.ref))).data).toMatchObject({ doc_ref: bad.ref, result: 'queued', version: 1 });
    expect(await deliveryOf(A.tenant, bad.ref)).toMatchObject({ status: 'queued', code: '', message: '' }); // lý do cũ không còn đúng
    await sync(A);
    expect(await deliveryOf(A.tenant, bad.ref)).toMatchObject({ status: 'posted', version: 1 });
    const settled = await press(A.key, await idOf(A, good.ref));
    expect([settled.status, settled.body.includes('Kế toán đã ghi sổ')]).toEqual([409, true]);
  });
  it('đơn đã huỷ mà Kế toán chưa xác nhận: danh sách, lọc và API nói đang huỷ, không nói đã ghi sổ; xong thì là đã huỷ', async () => {
    const s = await A.sellQr(); await sync(A);
    await A.voidSale(s.ref); await pump(A.tenant);
    const row = async () => (await rows()).find((r: { doc_ref: string }) => r.doc_ref === s.ref);
    const api = async () => (await call(A.key, 'GET', '/api/v1/kiot/ke-toan/hang-doi')).data.items.find((r: { doc_ref: string }) => r.doc_ref === s.ref);
    expect([(await row()).status, (await api()).cancelling]).toEqual(['cancelling', true]);
    expect((await rows('?f.status.in=posted')).map((r: { doc_ref: string }) => r.doc_ref)).not.toContain(s.ref);
    expect((await rows('?f.status.in=cancelling')).map((r: { doc_ref: string }) => r.doc_ref)).toEqual([s.ref]);
    await sync(A);
    expect([(await row()).status, (await api()).cancelling]).toEqual(['cancelled', false]);
  });
  it('kết nối: thấy đơn vị, địa chỉ, tình trạng, không có khoá; nút tạm dừng / tiếp tục chạy với đúng dữ liệu màn gửi', async () => {
    const id = A.tenant, get = async () => (await call(A.key, 'GET', `${SHOP}/${id}`)).data;
    expect(await get()).toMatchObject({ name: 'gia', base_url: fake.url, state: 'sending' });
    expect(JSON.stringify(await get())).not.toContain(KEY);
    expect((await call(A.key, 'GET', `${SHOP}/${B.tenant}`)).status).toBe(404);
    expect((await call(A.key, 'POST', '/api/v1/kiot/ke-toan/tam-dung', { id })).status).toBe(200);
    expect(await get()).toMatchObject({ state: 'paused', pause_reason: 'Tạm dừng từ màn quản trị' });
    expect((await call(A.key, 'POST', '/api/v1/kiot/ke-toan/tiep-tuc', { id })).status).toBe(200);
    expect((await get()).state).toBe('sending');
  });
  it('metadata: người có quyền gửi thấy nút; thu ngân không thấy màn', async () => {
    const mine = await screens(A.key);
    const of = (k: string) => mine.find((s) => s.key === k)!;
    expect(of('kiot.chung-tu-ke-toan').actions.map((a) => a.id)).toEqual(['kiot.ke-toan.gui-lai-dong']);
    expect(of('kiot.ket-noi-ke-toan').actions.map((a) => a.id)).toEqual(['kiot.ke-toan.tam-dung', 'kiot.ke-toan.tiep-tuc']);
    expect((await screens(A.cashier)).filter((s) => s.key.endsWith('ke-toan'))).toEqual([]);
  });
});

describe('kiot:selfcheck', () => {
  // [2026-12-28 10:18 AM Johnny Chu - Chu Hoàng Anh] L3-DS-NOI
  it('--danh-sach: mọi cửa hàng kèm đã nối hay chưa nối, đang tạm dừng thì nói; không gọi Kế toán, không in khoá', async () => {
    const { listConnections } = await import('../src/ke-toan/lenh-tu-kiem.js');
    await q('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $3)', [BASE + 2, `kiotm-le-${BASE}`, 'Cửa hàng lẻ']);
    const [a, b] = await Promise.all([A, B].map(async (s) => (await q<{ code: string }>('SELECT code FROM tenants WHERE id = $1', [s.tenant]))[0]!.code));
    await q("UPDATE kiot_accounting_shop SET paused_at = now(), pause_reason = 'thử' WHERE tenant_id = $1", [B.tenant]);
    const out: string[] = [], goi = vi.spyOn(globalThis, 'fetch');
    expect(await listConnections((l) => out.push(l))).toBe(0);
    await q("UPDATE kiot_accounting_shop SET paused_at = NULL, pause_reason = '' WHERE tenant_id = $1", [B.tenant]);
    const line = (code: string) => out.filter((l) => l.startsWith(`${code} · `)), n = (await q<{ n: number }>('SELECT count(*)::int AS n FROM tenants WHERE is_active'))[0]!.n;
    expect(line(a!)).toEqual([expect.stringMatching(/: đã nối http.*\(đơn vị .+\)$/)]);
    expect(line(b!)).toEqual([expect.stringContaining('đang tạm dừng gửi')]);
    expect(line(`kiotm-le-${BASE}`)).toEqual([`kiotm-le-${BASE} · Cửa hàng lẻ: chưa nối`]);
    expect([out.length, goi.mock.calls.length]).toEqual([n + 1, 0]);
    goi.mockRestore();
    expect(out.join('\n')).not.toContain(KEY);
  });
  it('mọi cửa hàng nối đạt ⇒ mã 0; một cửa hàng hỏng ⇒ mã 1, nêu đúng mục; cửa hàng chưa nối ⇒ mã 1; không in khoá', async () => {
    const { runSelfCheck } = await import('../src/ke-toan/lenh-tu-kiem.js');
    const run = async (shop: Shop | string) => { const out: string[] = []; const code = await runSelfCheck(typeof shop === 'string' ? shop : (await q<{ code: string }>('SELECT code FROM tenants WHERE id = $1', [shop.tenant]))[0]!.code, (l) => out.push(l)); return { code, text: out.join('\n') }; };
    fake.lists['/api/v1/warehouses'] = (await q<{ kho: string; cn: string }>('SELECT kho, chi_nhanh AS cn FROM kiot_quay WHERE tenant_id = $1', [A.tenant])).map((w) => ({ code: w.kho, branchCode: w.cn, isActive: true }));
    const a = await run(A);
    expect(a.code, a.text).toBe(0);
    expect(a.text).toContain('PREFLIGHT');
    other.tenant = 'don-vi-khac';
    const b = await run(B);
    expect(b.code).toBe(1);
    expect(b.text).toMatch(/HỎNG TENANT .*don-vi-khac/);
    await other.stop();
    expect(await run(B)).toMatchObject({ code: 1, text: expect.stringContaining('HỎNG TENANT') });
    expect(await run('khong-co')).toMatchObject({ code: 1, text: expect.stringContaining('chưa nối') });
    expect(a.text + b.text).not.toContain(KEY);
  });
});
