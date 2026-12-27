// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:31 PM Johnny Chu - Chu Hoàng Anh] L4-KE — cấu hình kệ kiểm kho qua HTTP thật trên PostgreSQL. Kỳ vọng theo open-pos@104b3075 class-tgs-pos-ajax-shelf-layout.php.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_020_000 + (Date.now() % 9000), B = A + 10_000, P = '/kiot/ton-kho/ke';
let k: Awaited<ReturnType<typeof khung>>;
const luu = (ten: string, shelves: object[], them: object = {}) => k.goi(ten, 'POST', P, { shelves, ...them });
const doc = (ten: string, q = '') => k.ok(k.goi(ten, 'GET', `${P}${q}`));

beforeAll(async () => {
  const n = (cn: string, tenant = A, them: object = {}) => ({ tenant, role: 'kiot_thu_ngan' as const, branchScope: [cn], ...them });
  k = await khung('kiotke', { tn1: n('CN1'), tn2: n('CN2'), tn3: n('CN3'), ql: { tenant: A, role: 'kiot_quan_ly' }, x: n('CN1', A, { bo: ['kiot:ke-kiem-sua'] }), y: n('CN1', A, { bo: ['kiot:ton-kho-xem'] }), la: n('CN1', B) });
  for (const cn of ['CN1', 'CN2', 'CN3']) await k.quay(A, `${cn}${k.RUN}`, `K${cn}`, cn);
  await k.quay(B, `L${k.RUN}`, 'KL', 'CN1');
});
afterAll(() => k?.dong());

describe('L4-KE cấu hình sắp xếp kệ kiểm kho', () => {
  it('chưa cấu hình ⇒ rỗng; lưu ⇒ đọc lại đúng thứ tự kệ và mã, đã chuẩn hoá; lưu lần nữa thay cả danh sách', async () => {
    expect(await doc('tn1')).toEqual({ chi_nhanh: 'CN1', shelves: [], updated_at: null });
    const r = await k.ok(luu('tn1', [{ name: ' Kệ sữa ', skus: ['0012', 'A', '0012'] }, { name: '', skus: ['B', 'A'] }, { name: 'rỗng', skus: [] }]));
    expect(r).toEqual({ chi_nhanh: 'CN1', shelves: [{ name: 'Kệ sữa', skus: ['0012', 'A'] }, { name: 'Kệ 2', skus: ['B'] }], updated_at: expect.any(String) }); expect(await doc('tn1')).toEqual(r);
    await k.ok(luu('tn1', [{ name: 'Mới', skus: ['B', '0012'] }])); expect((await doc('tn1')).shelves).toEqual([{ name: 'Mới', skus: ['B', '0012'] }]);
  });

  it('lưu rỗng ⇒ xoá cấu hình, cũng rời danh sách tham khảo; xoá lần nữa không lỗi', async () => {
    await k.ok(luu('tn3', [{ name: 'T', skus: ['A'] }])); expect((await doc('tn1', '/nguon')).sources.map((s: { chi_nhanh: string }) => s.chi_nhanh)).toEqual(['CN3']);
    for (const ke of [[{ name: 'T', skus: [' '] }], []]) expect(await k.ok(luu('tn3', ke))).toEqual({ chi_nhanh: 'CN3', shelves: [], updated_at: null });
    expect((await doc('tn1', '/nguon')).sources).toEqual([]);
  });

  it('chi nhánh khác đã có cấu hình: không gồm mình, mới lưu đứng trước, có số mã và số kệ; lấy về xem thì cấu hình của mình chưa đổi', async () => {
    await k.ok(luu('tn2', [{ name: 'S', skus: ['A', 'B'] }, { name: 'T', skus: ['C'] }])); await k.ok(luu('tn3', [{ name: 'U', skus: ['D'] }]));
    const { sources } = await doc('tn1', '/nguon'); expect(sources).toEqual([{ chi_nhanh: 'CN3', count: 1, shelves: 1, updated_at: expect.any(String) }, { chi_nhanh: 'CN2', count: 3, shelves: 2, updated_at: expect.any(String) }]);
    const truoc = await doc('tn1'); expect((await doc('tn1', '/tu?tu_chi_nhanh=CN2')).shelves).toEqual([{ name: 'S', skus: ['A', 'B'] }, { name: 'T', skus: ['C'] }]); expect(await doc('tn1')).toEqual(truoc);
    await k.ok(luu('tn3', [])); expect((await k.goi('tn1', 'GET', `${P}/tu?tu_chi_nhanh=CN3`)).statusCode).toBe(404); expect((await k.goi('tn1', 'GET', `${P}/tu?tu_chi_nhanh=LA`)).statusCode).toBe(404);
  });

  it('chỉ sửa được chi nhánh mình; thiếu quyền ⇒ 403; nhiều chi nhánh phải chọn; cửa hàng khác không thấy', async () => {
    const truoc = await doc('tn2'), ke = [{ name: 'X', skus: ['X'] }];
    expect([(await luu('tn1', ke, { chi_nhanh: 'CN2' })).statusCode, (await k.goi('tn1', 'GET', `${P}?chi_nhanh=CN2`)).statusCode, (await luu('x', ke)).statusCode, (await k.goi('y', 'GET', P)).statusCode, (await luu('ql', ke)).statusCode]).toEqual([403, 403, 403, 403, 400]);
    expect(await doc('tn2')).toEqual(truoc); expect([(await doc('la')).shelves, (await doc('la', '/nguon')).sources]).toEqual([[], []]);
  });

  it('vài nghìn mã một lần lưu; người lưu được ghi lại', async () => {
    const skus = Array.from({ length: 5000 }, (_, i) => `SKU${String(i).padStart(9, '0')}`); await k.ok(luu('ql', [{ name: 'Cả kho', skus }], { chi_nhanh: 'CN2' }));
    expect((await doc('tn2')).shelves[0].skus).toEqual(skus); expect(await pgq('SELECT sku_count, updated_by FROM kiot_ke_kiem WHERE tenant_id = $1 AND chi_nhanh = $2', [A, 'CN2'])).toEqual([{ sku_count: 5000, updated_by: 'user:ql' }]);
  });
});
