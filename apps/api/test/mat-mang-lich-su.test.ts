// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:28 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — giá, thuế, chương trình khuyến mại như ở một giờ đã qua (0286), dùng tính lại đơn lập lúc mất mạng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 9861, B = 9862;
let k: Awaited<ReturnType<typeof khung>>;
let L: typeof import('../src/ban-mat-mang/lich-su.js'), N: typeof import('../src/ban-hang/nap.js'), P: typeof import('../src/khuyen-mai/nap.js');
let inTenant: <T>(tenant: number, f: (tx: any, t: string) => Promise<T>) => Promise<T>;
let X = '', n = 0;
/** Giờ của CSDL, không phải của máy chạy test. */
const now = async (): Promise<Date> => { const d = (await pgq('SELECT clock_timestamp() AS d'))[0]!.d as Date; await new Promise((r) => setTimeout(r, 15)); return new Date(d.getTime() + 5); };
const itemAt = (id: string, at?: Date, kho = 'KA', tenant = A) => inTenant(tenant, (tx, t) => N.loadItems(tx, t, [id], kho, at)).then((m) => m.get(id));
const programsAt = (at: Date, past = true, coupons: string[] = [], tenant = A) => inTenant(tenant, (tx, t) => P.loadPrograms(tx, t, at, '', coupons, [], undefined, false, past));
const kernel = async (at: Date, past = true) => (await programsAt(at, past)).programs((x) => x);
/** Sửa đúng dòng đang có bằng PATCH như màn giá và màn thuế. */
const patch = async (table: 'kiot_gia' | 'kiot_hang_ban', path: string, item: string, body: Row) => {
  const row = (await pgq(`SELECT * FROM ${table} WHERE tenant_id = $1 AND item_id = $2 ORDER BY 1 LIMIT 1`, [A, item]))[0]!;
  return k.ok(k.goi('ql', 'PATCH' as 'PUT', `${path}/${String(row.id ?? item)}`, body));
};
const program = (them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `L${++n}`, name: `CT ${n}`, kind: 'percent', active: true, rules: [{ type: 'percent', item_id: X, pct: '10' }], ...them }));

beforeAll(async () => {
  k = await khung('mmls', { ql: { tenant: A, role: 'kiot_quan_ly' }, qlB: { tenant: B, role: 'kiot_quan_ly' } });
  L = await import('../src/ban-mat-mang/lich-su.js'); N = await import('../src/ban-hang/nap.js'); P = await import('../src/khuyen-mai/nap.js');
  const { db } = await import('@bizcity/platform/db/client'), { withRequestContext } = await import('@bizcity/platform/core/request-context');
  inTenant = (tenant, f) => withRequestContext({ requestId: 'mmls', correlationId: 'mmls', tenantId: String(tenant) }, () => db.transaction().execute((tx) => f(tx, String(tenant))));
  for (const t of [A, B]) await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [t]);
  X = await k.hang('ql', `LS${k.RUN}`, 'KA', '0');
}, 120_000);
afterAll(async () => { await k?.dong(); });

describe('P-OFF — giá, thuế và khuyến mại theo giờ lập đơn', () => {
  it('giá đổi rồi vẫn đọc lại được giá lúc lập đơn', async () => {
    const t1 = await now();
    await patch('kiot_gia', '/kiot/gia', X, { gia: '120000' });
    const t2 = await now();
    await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: X, unit: 'Chai', kho: 'KA', gia: '90000' }));
    expect((await itemAt(X, t1))).toMatchObject({ companyPrices: { Chai: '100000.0000' }, shopPrices: {} });
    expect((await itemAt(X, t2))).toMatchObject({ companyPrices: { Chai: '120000.0000' }, shopPrices: {} });
    expect((await itemAt(X))).toMatchObject({ companyPrices: { Chai: '120000.0000' }, shopPrices: { Chai: '90000.0000' } });
    expect(await itemAt(X, await now())).toEqual(await itemAt(X));
  });

  it('giá riêng của cửa hàng đã xoá vẫn đúng ở giờ trước khi xoá', async () => {
    const before = await now();
    await pgq(`DELETE FROM kiot_gia WHERE tenant_id = $1 AND item_id = $2 AND kho = 'KA'`, [A, X]);
    expect((await itemAt(X, before))?.shopPrices).toEqual({ Chai: '90000.0000' });
    expect((await itemAt(X, await now()))?.shopPrices).toEqual({});
  });

  it('thuế suất đổi sau khi lập đơn: đơn cũ giữ thuế cũ', async () => {
    const before = await now();
    await patch('kiot_hang_ban', '/kiot/hang-ban', X, { tax_code: 'R10' });
    expect((await itemAt(X, before))?.taxCode).toBe('R08');
    expect((await itemAt(X, await now()))?.taxCode).toBe('R10');
  });

  it('chưa khai giá và thuế ở giờ hỏi thì không có, không mượn giá về sau', async () => {
    const before = await now();
    const y = await k.hang('ql', `LM${k.RUN}`, 'KA', '0');
    expect(await itemAt(y, before)).toBeUndefined();
    expect(await inTenant(A, (tx, t) => L.historyGaps(tx, t, [y], 'KA', before))).toEqual([]);
  });

  it('chương trình sửa hoặc lưu trữ sau giờ lập đơn: tính theo bản lúc đó', async () => {
    const c = await program();
    const v1 = await now();
    await program({ id: c.id, version: c.version, code: c.code, rules: [{ type: 'percent', item_id: X, pct: '25' }] });
    const v2 = await now();
    await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${c.id}/luu-tru`, {}));
    const one = async (at: Date) => (await programsAt(at)).versionOf(c.id);
    expect((await one(v1)).version).toBe(1);
    expect((await one(v2)).version).toBe(2);
    expect((await one(v1)).hash).not.toBe((await one(v2)).hash);
    expect(JSON.stringify((await kernel(v1)).find((p) => p.id === c.id)!.rules)).toContain('10');
    expect((await kernel(await now())).some((p) => p.id === c.id)).toBe(false);
    expect((await kernel(v1, false)).some((p) => p.id === c.id)).toBe(false);
  });

  it('nội dung có từ trước khi mở lịch sử: trước mốc còn lưu thì báo không biết chắc', async () => {
    const z = `CU${k.RUN}`, mark = new Date('2026-12-20T00:00:00Z');
    await pgq(`INSERT INTO kiot_gia_luu (tenant_id, item_id, unit, kho, gia, valid_from, co_san) VALUES ($1, $2, 'Chai', '', 50000, $3, true)`, [A, z, mark]);
    await pgq(`INSERT INTO kiot_khuyen_mai_luu (tenant_id, program_id, dong, valid_from, co_san) VALUES ($1, $2, NULL, $3, true)`, [A, z, mark]);
    const gaps = (at: string) => inTenant(A, async (tx, t) => [await L.historyGaps(tx, t, [z, X], 'KA', new Date(at)), (await L.programGaps(tx, t, new Date(at))).filter((p) => p === z)]);
    expect(await gaps('2026-12-19T00:00:00Z')).toEqual([[z], [z]]);
    expect(await gaps('2026-12-21T00:00:00Z')).toEqual([[], []]);
  });

  it('lịch sử không sửa được, và cửa hàng khác không đọc được', async () => {
    for (const table of ['kiot_gia_luu', 'kiot_hang_ban_luu', 'kiot_khuyen_mai_luu']) {
      await expect(pgq(`UPDATE ${table} SET valid_from = now() WHERE tenant_id = $1`, [A])).rejects.toThrow();
      const { sql } = await import('kysely');
      const seen = await inTenant(B, (tx) => sql<{ tenant_id: string }>`SELECT DISTINCT tenant_id::text FROM ${sql.table(table)} WHERE tenant_id = ${A}`.execute(tx));
      expect(seen.rows).toEqual([]);
    }
  });
});
