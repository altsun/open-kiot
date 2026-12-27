// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:42 PM Johnny Chu - Chu Hoàng Anh] L2-DEM — đếm kho chỉ trong phạm vi chi nhánh, qua API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_150_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let KA = '', KB = '', CHUNG = '', TONG = '', TRONG = '', X = '';
const dem = async (ten: string, kho: string, counted: string) => { const r = await k.goi(ten, 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: X, counted }] }); return [r.statusCode, r.statusCode === 201 ? '' : String(r.body.match(/BRANCH_OUT_OF_SCOPE/) ?? r.body)]; };
const ton = async (kho: string) => (await pgq('SELECT qty_base::int AS n FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, X]))[0]?.n ?? null;

beforeAll(async () => {
  const them = ['kiot:ton-kho-sua'];
  k = await khung('kiotdem', { ql: { tenant: A, role: 'kiot_quan_ly' }, a: { tenant: A, role: 'kiot_quan_ly', them, branchScope: ['CNA'] }, b: { tenant: A, role: 'kiot_quan_ly', them, branchScope: ['CNB'] }, hai: { tenant: A, role: 'kiot_quan_ly', them, branchScope: ['CNC', 'CNB'] } });
  [KA, KB, CHUNG, TONG, TRONG] = ['A', 'B', 'C', 'T', 'R'].map((x) => `${x}${k.RUN}`) as [string, string, string, string, string];
  for (const [q, kho, cn] of [['1', KA, 'CNA'], ['2', KB, 'CNB'], ['3', CHUNG, 'CNA'], ['4', CHUNG, 'CNC'], ['5', TRONG, '']] as const) await k.quay(A, `Q${q}${k.RUN}`, kho, cn);
  X = await k.hang('ql', `X${k.RUN}`, KB, '50');
});
afterAll(() => k?.dong());

describe('L2-DEM phạm vi chi nhánh khi đếm kho', () => {
  it('người chi nhánh A đếm được kho A, không đếm được kho chi nhánh B; số tồn kho B giữ nguyên', async () => {
    expect(await dem('a', KA, '10')).toEqual([201, '']);
    expect(await dem('a', KB, '1')).toEqual([403, 'BRANCH_OUT_OF_SCOPE']);
    expect([await ton(KA), await ton(KB)]).toEqual([10, 50]);
    expect(await dem('b', KB, '40')).toEqual([201, '']);
    expect(await dem('hai', KB, '41')).toEqual([201, '']);
  });
  it('kho dùng chung: thuộc một chi nhánh trong đó là đếm được, chi nhánh khác thì không', async () => {
    expect([await dem('a', CHUNG, '5'), await dem('hai', CHUNG, '6'), await dem('b', CHUNG, '7')]).toEqual([[201, ''], [201, ''], [403, 'BRANCH_OUT_OF_SCOPE']]);
    expect(await ton(CHUNG)).toBe(6);
  });
  it('kho không quầy nào dùng chỉ người toàn cửa hàng đếm được; kho của quầy chưa khai chi nhánh thì ai có quyền cũng đếm được', async () => {
    expect(await dem('a', TONG, '3')).toEqual([403, 'BRANCH_OUT_OF_SCOPE']);
    expect(await ton(TONG)).toBeNull();
    expect([await dem('ql', TONG, '3'), await dem('ql', KA, '11'), await dem('b', TRONG, '2')]).toEqual([[201, ''], [201, ''], [201, '']]);
  });
});
