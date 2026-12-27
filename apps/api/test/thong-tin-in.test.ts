// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:34 PM Johnny Chu - Chu Hoàng Anh] P5-TC — thông tin cửa hàng in trên phiếu qua HTTP thật trên PostgreSQL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

type Row = Record<string, any>;
const PATH = '/api/v1/kiot/cai-dat/cua-hang', TRONG = { name: '', phone: '', address: '', hours: '', website: '', logo: '' };
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, B: Shop;
const get = async (key: string) => { const r = await env.req('GET', PATH, key); expect(r.statusCode, r.body).toBe(200); return r.json().data as Row; };
const put = (body: object, key = A.key) => env.req('PUT', PATH, key, body);

beforeAll(async () => {
  const base = 1_660_000 + (Date.now() % 9000) * 2;
  env = await openShops('kiottc', [base, base + 1], 'CN01'); [A, B] = env.shops as [Shop, Shop];
});
afterAll(() => env?.server.close());

describe('P5-TC thông tin cửa hàng in trên phiếu', () => {
  it('chưa khai thì mọi ô trống, không có số mẫu; thu ngân đọc được để in', async () => {
    expect(await get(A.cashier)).toEqual({ shop: TRONG, branches: [{ branch: 'CN01', ...TRONG, theme: '' }], counters: [{ code: A.quay, branch: 'CN01' }], einvoice_issuer: 'none' });
  });
  it('lưu chung và lưu riêng chi nhánh: làm sạch chữ, ô không gửi thì giữ nguyên, cửa hàng khác không đổi, có dòng nhật ký', async () => {
    expect((await put({ branch: '*', name: '  Sữa <b>Mẫu</b>\n ', phone: '19001234', hours: '7h - 21h30', logo: 'https://anh.mau/l.png' })).statusCode).toBe(200);
    expect((await put({ branch: '*', website: 'mau.vn' })).statusCode).toBe(200);
    const r = await put({ branch: 'CN01', name: 'Sữa Mẫu Cầu Giấy', address: '2 phố Mẫu' });
    expect(r.json().data).toMatchObject({ shop: { name: 'Sữa Mẫu', phone: '19001234', address: '', hours: '7h - 21h30', website: 'mau.vn', logo: 'https://anh.mau/l.png' }, branches: [{ branch: 'CN01', ...TRONG, name: 'Sữa Mẫu Cầu Giấy', address: '2 phố Mẫu' }] });
    expect((await get(B.key)).shop).toEqual(TRONG);
    const log = (await env.req('GET', `/api/v1/kiot/nhat-ky?quay=${A.quay}&act=kiot.shop-info.set`, A.key)).json().data.log;
    expect([log.total, log.rows[0].label]).toEqual([3, 'Lưu thông tin cửa hàng in trên phiếu']);
  });
  it('dài quá, logo không phải https, chi nhánh lạ, người không có quyền: từ chối, không đổi gì', async () => {
    const before = await get(A.key);
    const codes = [await put({ branch: '*', name: 'x'.repeat(201) }), await put({ branch: '*', logo: 'http://anh.mau/l.png' }), await put({ branch: '*', logo: 'https://a.vn/"onerror=1' }), await put({ branch: 'LA', name: 'x' }), await put({ branch: '*', name: 'x' }, A.cashier)].map((r) => r.statusCode);
    expect(codes).toEqual([400, 400, 400, 404, 403]);
    expect(await get(A.key)).toEqual(before);
    expect(await q('SELECT 1 FROM kiot_thong_tin_in WHERE tenant_id = $1', [A.tenant])).toHaveLength(2);
  });
  it('giao diện: người bán hàng ở chi nhánh đổi được, không đụng thông tin in; khoá lạ, bản tự bật theo khổ màn và chi nhánh lạ bị từ chối', async () => {
    const theme = (branch: string, v: string, key = A.cashier) => env.req('PUT', '/api/v1/kiot/cai-dat/giao-dien', key, { branch, theme: v }), of = async (s: Shop) => (await get(s.key)).branches[0];
    const before = await of(A);
    expect((await theme('CN01', 'noel')).json().data).toEqual({ branch: 'CN01', theme: 'noel' });
    expect(await of(A)).toEqual({ ...before, theme: 'noel' });
    expect((await of(B)).theme).toBe('');
    expect((await put({ branch: 'CN01', phone: '19005678' })).statusCode).toBe(200);
    expect(await of(A)).toMatchObject({ theme: 'noel', phone: '19005678' }); // lưu thông tin in không làm mất giao diện
    expect([await theme('CN01', 'la'), await theme('CN01', 'dien_thoai'), await theme('LA', 'noel')].map((r) => r.statusCode)).toEqual([400, 400, 404]);
    expect((await theme('CN01', 'mac_dinh')).statusCode).toBe(200);
    expect((await of(A)).theme).toBe('');
  });
});
