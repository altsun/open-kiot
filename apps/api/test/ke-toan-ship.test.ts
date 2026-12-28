// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:30 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — tiền ship thu hộ sang Kế toán (NT-BH-111; open-ketoan@e387cf7f4:modules/pos/api/ship-collect.ts:20-110). PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const BASE = 2_100_000 + (Date.now() % 9000) * 2;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop, B: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const api = (s: Shop, method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => env.req(method, `/api/v1/kiot${path}`, s.key, body);
const switchShip = async (s: Shop) => { const r = await api(s, 'PUT', '/cai-dat/ban-hang', { ship_collect: true, reason: 'thử tiền ship' }); expect(r.statusCode, r.body).toBe(200); };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotsh', [BASE, BASE + 1]);
  [A, B] = env.shops as [Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_ship_00000000');
  for (const s of [A, B]) await switchShip(s);
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); }); beforeEach(() => { fake.reset(); });

const id = (ref: string) => ref.slice('kiot.sale:'.length);
const receipt = (ref: string, n = 1) => `kiot.ship_receipt:${id(ref)}:${n}`, journal = (ref: string) => `kiot.ship_journal:${id(ref)}`;
const round = async (n = 1, s = A) => { for (let i = 0; i < n; i++) { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); } };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const cash = { ship_collect: '30000', payments: [{ method: 'TM', amount: '138000' }] };
const states = async (ref: string) => Promise.all([ref, receipt(ref), journal(ref)].map(async (r) => (await deliveryOf(A.tenant, r))?.status));
const moveTo = async (s: Shop, from: string, to: string, facts?: object) =>
  expect((await env.req('PUT', '/api/v1/kiot/cai-dat/cat-chuyen', s.key, { from, to, reason: 'thử P4-2', ...(facts ? { facts } : {}) })).statusCode).toBe(200);
const resend = async (ref: string) => (await api(A, 'POST', '/ke-toan/gui-lai', { doc_refs: [ref] })).json().data.results[0];

describe('L3-SHIP-KT tiền ship thu hộ sang Kế toán (đầu Kế toán giả)', () => {
  it('khách lẻ trả tiền mặt: phiếu bán không có tiền ship; một phiếu thu rồi một phiếu kế toán sang tiền giữ hộ, đi sau phiếu thu', async () => {
    const s = await A.sell('1', cash);
    expect(s.status).toBe(201);
    await round(); // đơn trước
    expect([await states(s.ref), fake.batchSizes]).toEqual([['posted', 'queued', 'queued'], [1]]);
    await round();
    expect(await states(s.ref)).toEqual(['posted', 'posted', 'queued']);
    await round();
    expect(await states(s.ref)).toEqual(['posted', 'posted', 'posted']);
    expect((await deliveryOf(A.tenant, s.ref))?.payload).toMatchObject({ totals: { total: 108000 }, payments: [{ methodCode: 'TM', amount: 108000 }] });
    const r = (await deliveryOf(A.tenant, receipt(s.ref)))?.payload as Record<string, unknown>;
    expect(r).toMatchObject({ docType: 'customer_payment', docNo: `${s.no}-SH`, docDate: today(), direction: 'in', methodCode: 'TM', description: `Tiền ship thu hộ đơn ${s.no}`, totals: { total: 30000 }, sourceSystem: 'kiot' });
    expect([r.lines, 'partner' in r]).toEqual([[{ lineKey: '1', amount: 30000 }], false]); // không gắn hoá đơn, Kế toán tự gán khách lẻ
    expect((await deliveryOf(A.tenant, journal(s.ref)))?.payload).toMatchObject({ docType: 'manual_journal', docNo: `${s.no}-SHK`, docDate: today(), partner: { code: 'KHACH-LE', name: 'Khách lẻ' }, totals: { total: 30000 },
      lines: [{ lineKey: '1', reasonCode: 'POS-SHIP-THU-HO', amount: 30000, partnerCode: 'KHACH-LE' }] });
    expect(fake.money.received([s.ref, 'kiot.ship_']).TM).toBe(138000);
  });

  it('khách có tên, ship cắt từ hai hình thức: hai phiếu thu đúng số và hình thức, một phiếu kế toán tổng; sự kiện tới lặp không thêm chứng từ', async () => {
    const s = await A.sell('1', { ship_collect: '30000', payments: [{ method: 'CK', amount: '118000' }, { method: 'TM', amount: '20000' }], partner_name: 'Cô Tư', partner_phone: '0976000123' });
    expect(s.status).toBe(201);
    await pump(A.tenant);
    const n = (await deliveries(A.tenant)).length;
    await q(`UPDATE event_deliveries SET status = 'pending', next_at = now() WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE tenant_id = $1 AND subject = $2)`, [A.tenant, s.ref]);
    await round(3);
    expect((await deliveries(A.tenant)).length).toBe(n);
    const p = await Promise.all([receipt(s.ref, 1), receipt(s.ref, 2), journal(s.ref)].map(async (r) => (await deliveryOf(A.tenant, r))?.payload as Record<string, any>));
    expect(p.map((d) => [d.docNo, d.methodCode, d.totals.total, d.partner.name])).toEqual([[`${s.no}-SH-1`, 'TM', 20000, 'Cô Tư'], [`${s.no}-SH-2`, 'CK', 10000, 'Cô Tư'], [`${s.no}-SHK`, undefined, 30000, 'Cô Tư']]);
    expect(p[2]!.lines[0].partnerCode).toBe(p[0]!.partner.code);
  });

  it('đơn không có tiền ship, và cửa hàng không nối Kế toán: không có chứng từ tiền ship', async () => {
    const s = await A.sell(), b = await B.sell('1', cash);
    await pump(A.tenant); await pump(B.tenant);
    expect([b.status, await deliveryOf(A.tenant, journal(s.ref)), (await deliveries(B.tenant)).length]).toEqual([201, undefined, 0]);
  });

  it('huỷ đơn chờ tiền: tiền ship chưa gửi thì rút, đã gửi thì báo Kế toán huỷ đủ các chứng từ', async () => {
    const wait = { ship_collect: '30000', qr_wait: true, payments: [{ method: 'TM', amount: '30000' }, { method: 'QR', amount: '108000' }] };
    const s = await A.sell('1', wait);
    await round(3);
    expect(await states(s.ref)).toEqual(['posted', 'posted', 'posted']);
    await A.voidSale(s.ref, 'Khách bỏ đi');
    await round(2);
    expect(await states(s.ref)).toEqual(['cancelled', 'cancelled', 'cancelled']);
    expect([...fake.cancels].sort()).toEqual([s.ref, receipt(s.ref), journal(s.ref)].sort());
    // sự kiện huỷ còn ở outbox: hàng đợi vẫn không gửi tiền ship của đơn đã huỷ
    const v = await A.sell('1', wait);
    await pump(A.tenant); await A.voidSale(v.ref);
    await skipWait(A.tenant); await deliver(A.tenant); await round(2);
    expect([await states(v.ref), [v.ref, receipt(v.ref), journal(v.ref)].map((k) => fake.docs.has(k))]).toEqual([['cancelled', 'cancelled', 'cancelled'], [false, false, false]]);
  });

  it('Kế toán thiếu lý do POS-SHIP-THU-HO: phiếu kế toán nằm ở hàng đợi kèm câu lỗi, đơn và phiếu thu không hỏng; khai xong gửi lại thì ghi sổ một lần', async () => {
    fake.noReason.add('POS-SHIP-THU-HO');
    const s = await A.sell('1', cash);
    await round(5);
    expect([s.status, await states(s.ref)]).toEqual([201, ['posted', 'posted', 'accepted_error']]);
    const d = await deliveryOf(A.tenant, journal(s.ref));
    expect([d?.next_step, d?.message]).toEqual(['none', 'Lý do POS-SHIP-THU-HO chưa khai']);
    fake.noReason.clear();
    expect(await resend(journal(s.ref))).toMatchObject({ result: 'queued', version: 1 });
    await round();
    expect([await states(s.ref), fake.docs.get(journal(s.ref))?.status, fake.bodies.get(`${journal(s.ref)}@1`)?.size]).toEqual([['posted', 'posted', 'posted'], 'posted', 1]);
  });

  it('khoá API thiếu quyền lập phiếu kế toán: chỉ phiếu đó dừng kèm mã lỗi, cửa hàng không bị tạm dừng, đơn sau vẫn gửi; cấp quyền rồi gửi lại được', async () => {
    fake.noRight.add('manual_journal');
    const s = await A.sell('1', cash);
    await round(2);
    const next = await A.sell('1', cash); // phiếu kế toán của đơn đầu và đơn sau đi cùng một lô
    await round(3);
    expect([await states(s.ref), await states(next.ref)]).toEqual([['posted', 'posted', 'rejected_blocked'], ['posted', 'posted', 'rejected_blocked']]);
    expect(await deliveryOf(A.tenant, journal(s.ref))).toMatchObject({ next_step: 'none', code: 'LEDGER_PERMISSION', message: 'Không có quyền lập manual_journal' });
    expect((await q<{ paused_at: unknown }>('SELECT paused_at FROM kiot_accounting_shop WHERE tenant_id = $1', [A.tenant]))[0]?.paused_at).toBeNull();
    fake.noRight.clear();
    expect(await resend(journal(s.ref))).toMatchObject({ result: 'queued' });
    await round();
    expect(await states(s.ref)).toEqual(['posted', 'posted', 'posted']);
  });

  it('đối soát ngày: phiếu thu và phiếu kế toán của tiền ship đều khớp, chưa gửi thì nêu ra; tổng phiếu thu gồm ship một lần', async () => {
    const day = async () => (await api(A, 'GET', `/ke-toan/doi-soat?date=${today()}`)).json().data;
    await round(3); // hết việc của các ca trước
    const before = await day();
    const s = await A.sell('1', cash);
    const open = await day();
    expect(open.differences.filter((d: { doc_ref: string }) => [receipt(s.ref), journal(s.ref)].includes(d.doc_ref)).map((d: { doc_no: string; result: string; kiot_total: string }) => [d.doc_no, d.result, d.kiot_total]).sort())
      .toEqual([[`${s.no}-SH`, 'not_queued', '30000'], [`${s.no}-SHK`, 'not_queued', '30000']]);
    await round(3);
    const after = await day();
    expect([after.counts.only_in_ledger, after.counts.posted - before.counts.posted, Number(after.receipt_total) - Number(before.receipt_total), Number(after.posted_receipt_total) - Number(before.posted_receipt_total), Number(after.transfer_total)]).toEqual([before.counts.only_in_ledger, 3, 30000, 30000, 0]);
  });

  it('tự kiểm: bật thu hộ tiền ship thì kiểm lý do ở Kế toán; thiếu, ngừng dùng hay chưa đủ hai tài khoản đều báo hỏng', async () => {
    const line = async () => (await api(A, 'POST', '/ke-toan/tu-kiem', {})).json().data.checks.find((c: { code: string }) => c.code === 'SHIP_REASON')?.level;
    const put = (x?: object) => { fake.lists['/api/v1/posting/reasons'] = x ? [{ code: 'POS-SHIP-THU-HO', kind: 'journal', debitAccount: '1311', creditAccount: '33888', isActive: true, ...x }] : []; };
    const got: unknown[] = [];
    for (const x of [undefined, { isActive: false }, { kind: 'receipt' }, { creditAccount: null }, {}]) { put(x); got.push(await line()); }
    expect(got).toEqual(['fail', 'fail', 'fail', 'fail', 'ok']);
    expect((await api(A, 'PUT', '/cai-dat/ban-hang', { ship_collect: false, reason: 'thử tắt' })).statusCode).toBe(200);
    expect(await line()).toBeUndefined();
    await switchShip(A);
  });

  it('cửa hàng đang để hệ khác ghi sổ: tiền ship giữ lại cùng đơn, không gửi', async () => {
    await connect(B.tenant, fake.url, 'kt_ship_00000000');
    await moveTo(B, 'native', 'legacy'); await moveTo(B, 'legacy', 'shadow');
    const s = await B.sell('1', cash);
    await round(3, B);
    expect((await deliveries(B.tenant)).map((d) => [d.doc_ref, d.ledger, d.code, d.sent_count])).toEqual([s.ref, receipt(s.ref), journal(s.ref)].map((r) => [r, 'hold', 'CUTOVER_NO_POST', 0]));
  });
});
