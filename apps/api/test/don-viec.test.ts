// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:22 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — đánh dấu đã in bill, lọc theo dấu đó; mã QR phần còn nợ không ghi khoản thu. API thật trên PostgreSQL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_990_000 + (Date.now() % 9000), B = A + 10_000;
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '';
type Row = Record<string, any>;
const ban = (): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] }));
const inBill = (s: Row, ten = 'tn', khoa?: string) => k.goi(ten, 'POST', `/kiot/ban-hang/${s.sale_id}/da-in`, {}, khoa);
const ds = async (them = ''): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}${them}`));

beforeAll(async () => {
  k = await khung('kiotdv', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `DV${k.RUN}`;
  await k.quay(A, Q, `KD${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KD${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-DON-VIEC đã in bill', () => {
  it('mỗi lần in một dấu, đếm được; gọi lại cùng khoá không thêm; lọc đã in và chưa in, số tổng theo bộ lọc', async () => {
    const a = await ban(), b = await ban();
    expect((await k.ok(inBill(a, 'tn', 'dv-khoa-1'))).print_count).toBe(1);
    expect((await k.ok(inBill(a, 'tn', 'dv-khoa-1'))).print_count).toBe(1);
    expect((await k.ok(inBill(a))).print_count).toBe(2);
    expect((await ds()).items.map((x: Row) => [x.sale_id, x.print_count])).toEqual([[b.sale_id, 0], [a.sale_id, 2]]);
    const yes = await ds('&printed=yes'), no = await ds('&printed=no');
    expect([yes.items.map((x: Row) => x.sale_id), yes.total, no.items.map((x: Row) => x.sale_id), no.total]).toEqual([[a.sale_id], 1, [b.sale_id], 1]);
    expect(await pgq('SELECT i.created_by, i.created_by_name FROM kiot_sale_in_bill i JOIN kiot_sale s ON s.id = i.sale_id WHERE s.doc_ref = $1', [a.sale_id])).toEqual([{ created_by: 'user:tn', created_by_name: 'tn' }, { created_by: 'user:tn', created_by_name: 'tn' }]);
  });
  it('người ngoài chi nhánh và cửa hàng khác không đánh dấu được; dấu không đổi đơn, không phát sự kiện', async () => {
    const s = await ban(), truoc = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`)), suKien = async () => (await pgq('SELECT count(*)::int AS n FROM event_outbox WHERE tenant_id = $1', [A]))[0]!.n;
    const n = await suKien();
    expect([(await inBill(s, 'tn2')).statusCode, (await inBill(s, 'khac')).statusCode]).toEqual([403, 404]);
    await k.ok(inBill(s));
    expect(await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`))).toEqual(truoc);
    expect(await suKien()).toBe(n);
    await expect(pgq('DELETE FROM kiot_sale_in_bill WHERE tenant_id = $1', [A])).rejects.toThrow();
  });
});
