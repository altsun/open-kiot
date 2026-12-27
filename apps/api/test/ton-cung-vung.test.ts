// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:07 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — tồn chi nhánh cùng vùng qua API thật trên PostgreSQL. Kỳ vọng theo open-ketoan modules/pos/api/actions/stock-others.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_410_000 + (Date.now() % 9000), B = A + 10_000;
let k: Awaited<ReturnType<typeof khung>>, X: string;
const kho = (cn: string) => `K${cn}${k.RUN}`, quay = (cn: string) => `Q${cn}${k.RUN}`;
const xem = (cn = 'CN1', ten = 'tn', item = X) => k.goi(ten, 'GET', `/kiot/ton-kho/cung-vung?quay=${quay(cn)}&item_id=${item}`);
const vung = (chi_nhanh: string, v: string, ten = '', ai = 'ql') => k.goi(ai, 'POST', '/kiot/vung-ban', { chi_nhanh, vung: v, ten });

beforeAll(async () => {
  k = await khung('kiotvung', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-xem', 'kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-xem', 'kiot:cau-hinh-sua'] }, mu: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-xem'] } });
  for (const cn of ['CN1', 'CN2', 'CN3', 'CN4', 'CN5', 'CN6']) await k.quay(A, quay(cn), kho(cn), cn);
  await k.quay(B, quay('CN1'), kho('CN1'), 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, kho('CN1'), '9');
  const Y = await k.hang('ql', `Y${k.RUN}`, kho('CN2'), '99'); expect(Y).not.toBe(X); // mã khác, không được lẫn số
  for (const [cn, counted] of [['CN2', '5'], ['CN3', '12.5'], ['CN5', '70']] as const) await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: kho(cn), lines: [{ item_id: X, counted }] }));
});
afterAll(() => k?.dong());

describe('L4-TON-VUNG tồn cửa hàng cùng vùng', () => {
  it('chi nhánh chưa khai vùng, hoặc vùng chỉ có mình nó: danh sách rỗng', async () => {
    expect(await k.ok(xem())).toEqual({ region: null, shops: [] });
    await k.ok(vung('CN1', 'BAC', 'Shop Một'));
    expect(await k.ok(xem())).toEqual({ region: 'BAC', shops: [] });
  });
  it('chỉ chi nhánh khác cùng vùng, kho bán của từng chi nhánh, còn hàng đứng trước; hết hàng vẫn hiện 0; người của một chi nhánh vẫn xem được; không có giá', async () => {
    for (const [cn, v, ten] of [['CN6', 'BAC', 'Shop Sáu'], ['CN2', 'BAC', 'Shop Hai'], ['CN3', 'BAC', 'Shop Ba'], ['CN4', 'BAC', ''], ['CN5', 'NAM', 'Shop Năm'], ['CN9', 'BAC', 'Chưa có quầy']] as const) await k.ok(vung(cn, v, ten));
    expect(await k.ok(xem())).toEqual({ region: 'BAC', shops: [{ chi_nhanh: 'CN3', name: 'Shop Ba', qty: '12.5' }, { chi_nhanh: 'CN2', name: 'Shop Hai', qty: '5' }, { chi_nhanh: 'CN4', name: '', qty: '0' }, { chi_nhanh: 'CN6', name: 'Shop Sáu', qty: '0' }] });
    expect(await k.ok(xem('CN5', 'ql'))).toEqual({ region: 'NAM', shops: [] });
  });
  it('quầy của chi nhánh khác, thiếu quyền 403; quầy lạ 404; thu ngân không khai được vùng; cửa hàng khác không thấy', async () => {
    expect([(await xem('CN2')).statusCode, (await xem('CN1', 'mu')).statusCode, (await vung('CN5', 'BAC', '', 'tn')).statusCode, (await xem('CN8', 'ql')).statusCode]).toEqual([403, 403, 403, 404]);
    await k.ok(vung('CN1', 'BAC', '', 'khac'));
    expect(await k.ok(xem('CN1', 'khac'))).toEqual({ region: 'BAC', shops: [] });
    expect(await pgq('SELECT count(*)::int AS n FROM kiot_vung_ban WHERE tenant_id = $1', [A])).toEqual([{ n: 7 }]);
  });
});
