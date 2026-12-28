// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:39 PM Johnny Chu - Chu Hoàng Anh] P5-KG — ngoài khung giờ thì không ra đơn. Ca của luật tự truyền giờ; ca qua API đặt khung cách giờ hiện tại hai tiếng nên chạy lúc nào cũng như nhau.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWindow, vnTime, windowOf } from '../src/khung-gio/luat.js';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

const PATH = '/api/v1/kiot/cai-dat/khung-gio', BR = 'CN01';
type Row = Record<string, any>;
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, B: Shop;
const put = (body: object, key = A.key) => env.req('PUT', PATH, key, { branch: BR, ...body });
const list = async (s: Shop) => (await env.req('GET', PATH, s.key)).json().data.items as Row[];
const later = (h: number) => vnTime(new Date(Date.now() + h * 3600_000));
const close = async () => { const w = { open: later(2), close: later(3) }, r = await put(w); expect(r.statusCode, r.body).toBe(200); return w; };
const sales = async () => (await q<{ n: number }>('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A.tenant]))[0]!.n;
const body = (over: object = {}) => ({ quay: A.quay, lines: [{ line_key: '1', item_id: A.item, qty: '1' }], payments: [{ method: 'TM', amount: '108000' }], ...over });

beforeAll(async () => {
  const base = 1_560_000 + (Date.now() % 9000) * 2;
  env = await openShops('kiotkg', [base, base + 1], BR);
  [A, B] = env.shops as [Shop, Shop];
});
afterAll(() => env?.server.close());

describe('P5-KG luật khung giờ', () => {
  const at = (vn: string) => new Date(`2026-12-27T${vn}:00+07:00`), D = { open: '06:30', close: '22:15' };
  const ok = (vn: string, w = D) => { try { checkWindow(w, at(vn)); return true; } catch { return false; } };
  it('tính theo giờ Việt Nam: 06:29 chưa bán, 06:30 bán được, 22:14 còn bán, 22:15 hết giờ', () => {
    expect(['06:29', '06:30', '22:14', '22:15', '00:00'].map((t) => ok(t))).toEqual([false, true, true, false, false]);
    expect(vnTime(new Date('2026-12-26T23:30:00Z'))).toBe('06:30');
  });
  it('khung qua đêm và khung cả ngày', () => {
    expect(['17:59', '18:00', '01:59', '02:00'].map((t) => ok(t, { open: '18:00', close: '02:00' }))).toEqual([false, true, true, false]);
    expect(['00:00', '12:00', '23:59'].map((t) => ok(t, { open: '08:00', close: '08:00' }))).toEqual([true, true, true]);
  });
  it('chưa đặt thì 06:30 tới 22:15; biến bán cả ngày chỉ có tác dụng ngoài bản chạy thật và không đè khung đã đặt', () => {
    expect(windowOf(undefined, {})).toEqual(D);
    expect(windowOf(undefined, { NODE_ENV: 'production', KIOT_BAN_CA_NGAY: '1' })).toEqual(D);
    expect(ok('23:00', windowOf(undefined, { KIOT_BAN_CA_NGAY: '1' }))).toBe(true);
    expect(windowOf({ open: '08:00', close: '09:00' }, { KIOT_BAN_CA_NGAY: '1' })).toEqual({ open: '08:00', close: '09:00' });
  });
});

describe('P5-KG ra đơn ngoài giờ', () => {
  beforeEach(async () => { expect((await put({ open: '', close: '' })).statusCode).toBe(200); });

  it('ngoài giờ: không ra đơn, không trừ tồn, báo khung giờ; mở lại thì bán được; cửa hàng khác không đổi', async () => {
    const n = await sales(), ton = () => q('SELECT * FROM kiot_stock_balance WHERE tenant_id = $1 ORDER BY 1, 2, 3', [A.tenant]), truoc = await ton();
    const w = await close();
    const r = await env.req('POST', '/api/v1/kiot/ban-hang', A.cashier, body());
    expect([r.statusCode, r.json().error.details]).toEqual([403, { code: 'SALE_WINDOW_CLOSED', ...w, now: expect.stringMatching(/^\d\d:\d\d$/) }]);
    expect(r.json().error.message).toContain(`${w.open} – ${w.close}`);
    expect([await sales(), await ton()]).toEqual([n, truoc]);
    expect((await B.sell()).status).toBe(201);
    await put({ open: later(-1), close: later(1) });
    expect((await A.sell()).status).toBe(201);
  });

  it('gửi lại đúng khoá của đơn đã ghi trước giờ đóng: trả đơn cũ, không báo ngoài giờ', async () => {
    const send = () => env.server.app.inject({ method: 'POST', url: '/api/v1/kiot/ban-hang', headers: { 'x-api-key': A.key, 'idempotency-key': `kg-lai-${A.tenant}` }, payload: body() });
    const first = (await send()).json().data; await close();
    const again = await send();
    expect([again.statusCode < 300, again.json().data.sale_no]).toEqual([true, first.sale_no]);
  });

  it('đổi hàng bị chặn và không để lại phiếu trả; trả hàng, thu nợ, tiền QR về vẫn làm được', async () => {
    expect((await env.req('PUT', '/api/v1/kiot/cai-dat/ban-hang', A.key, { sell_on_credit: true, reason: 'thử thu nợ ngoài giờ' })).statusCode).toBe(200);
    const s = await A.sell('2'), wait = await A.sellQr();
    const no = await env.req('POST', '/api/v1/kiot/ban-hang', A.key, body({ payments: [], debt: '108000', partner_name: 'Cô Ba', partner_phone: '0900000333' }));
    await close();
    const returns = () => q('SELECT return_no FROM kiot_return WHERE tenant_id = $1', [A.tenant]);
    const ex = await env.req('POST', '/api/v1/kiot/doi-hang', A.key, { quay: A.quay, return: { sale_no: s.no, reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: body().lines, payments: [] } });
    expect([ex.statusCode, ex.json().error?.details?.code, await returns()]).toEqual([403, 'SALE_WINDOW_CLOSED', []]);
    await A.giveBack(s.no, '1');
    await A.qrPaid(wait.ref, wait.waiting);
    expect((await returns())).toHaveLength(1);
    expect(no.statusCode, no.body).toBe(201);
    const thu = await env.req('POST', '/api/v1/kiot/thu-no', A.key, { quay: A.quay, partner_code: no.json().data.partner_code ?? '0900000333', payments: [{ method: 'TM', amount: '108000' }] });
    expect(thu.statusCode, thu.body).toBeLessThan(300);
  });

  // [2026-12-28 01:48 AM Johnny Chu - Chu Hoàng Anh] L3-BAO-CHAN
  it('đơn bị chặn thì phát sự kiện nêu quầy, giờ, khung giờ; quản lý được báo chuông một lần mỗi giờ; lệnh đúng giờ không phát gì', async () => {
    const su = () => q<Row>("SELECT data, subject FROM event_outbox WHERE tenant_id = $1 AND type = 'kiot.sale.blocked' ORDER BY seq", [A.tenant]);
    const chuong = () => q<Row>("SELECT title, body, link, audience_permission AS cho FROM notifications WHERE tenant_id = $1 AND source = 'kiot.sale-blocked'", [A.tenant]);
    const giao = async () => { const { dispatchOnce } = await import('@bizcity/platform/core/events'); while ((await dispatchOnce({ consumers: ['kiot.sale-blocked-notice'], tenantId: A.tenant })).done) { /* giao hết */ } };
    await giao(); await q("DELETE FROM notifications WHERE tenant_id = $1 AND source = 'kiot.sale-blocked'", [A.tenant]);
    const truoc = (await su()).length; await A.sell();
    const w = await close();
    for (const _ of [1, 2]) expect((await env.req('POST', '/api/v1/kiot/ban-hang', A.cashier, body())).statusCode).toBe(403);
    await vi.waitFor(async () => expect((await su()).length).toBe(truoc + 2), { timeout: 5000 });
    const [e] = (await su()).slice(-1);
    expect(e).toEqual({ subject: `kiot.branch:${BR}`, data: { branch: BR, counter: A.quay, reason: 'hours', ...w, now: expect.stringMatching(/^\d\d:\d\d$/), date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) } });
    await giao();
    expect([(await chuong()).slice(-1), await chuong().then((c) => c.length), await q("SELECT 1 FROM notifications WHERE tenant_id = $1 AND source = 'kiot.sale-blocked'", [B.tenant])]).toEqual([[{ title: `Chi nhánh ${BR}: có đơn bị chặn ngoài khung giờ bán`, body: `Lúc ${e!.data.now} · Quầy ${A.quay} · Khung giờ ${w.open} – ${w.close}`, link: '/thiet-lap/khung-gio', cho: 'kiot:cau-hinh-sua' }], new Set((await su()).slice(-2).map((x) => x.data.now.slice(0, 2))).size, []]);
  });

  it('đổi khung: giờ gõ thiếu số 0 vẫn nhận, giờ sai thì báo đúng ô, bỏ trống thì về mặc định; thu ngân và chi nhánh lạ bị từ chối', async () => {
    expect((await put({ open: '7:5', close: '23:00' })).json().data).toEqual({ branch: BR, open: '07:05', close: '23:00', custom: true });
    for (const [b, field] of [[{ open: '24:00', close: '22:00' }, 'open'], [{ open: '08:00', close: '' }, 'close']] as const) { const r = await put(b); expect([r.statusCode, r.json().error.details.code, r.json().error.details.field]).toEqual([400, 'TIME_INVALID', field]); }
    expect(await list(A)).toEqual([{ branch: BR, open: '07:05', close: '23:00', custom: true }]);
    expect((await put({ open: '', close: '' })).json().data).toEqual({ branch: BR, open: '06:30', close: '22:15', custom: false });
    expect([(await put({ open: '08:00', close: '09:00' }, A.cashier)).statusCode, (await put({ branch: 'KHAC', open: '08:00', close: '09:00' })).statusCode]).toEqual([403, 404]);
    expect(await list(B)).toEqual([{ branch: BR, open: '06:30', close: '22:15', custom: false }]);
  });
});
