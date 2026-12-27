// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:40 PM Johnny Chu - Chu Hoàng Anh] L2-ZSK — báo cho bên gửi Kế toán khi một dòng được chuyển sang bill Z: đúng một sự kiện cho mỗi dòng chuyển thật. API thật trên PostgreSQL thử.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_050_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '';
type Row = Record<string, any>;
const chuyen = (id: string, key: string) => k.goi('tn', 'POST', `/kiot/ban-hang/${id}/dong/${key}/bill-z`, {});
const suKien = (id: string) => pgq("SELECT data FROM event_outbox WHERE tenant_id = $1 AND subject = $2 AND type = 'kiot.sale.line-moved-to-z' ORDER BY seq", [A, id]).then((r) => r.map((x) => x.data));
const ban = (them: object = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, payments: [{ method: 'TM', amount: '100000' }],
  lines: [{ line_key: '1', item_id: AO, qty: '1' }, ...['2', '3'].map((key) => ({ line_key: key, item_id: AO, qty: '1', is_gift: true, manual_reason: 'Khách quen' }))], ...them }));

beforeAll(async () => {
  k = await khung('kiotzsk', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `ZS${k.RUN}`;
  await k.quay(A, Q, `KS${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KS${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-ZSK sự kiện chuyển dòng sang bill Z', () => {
  it('mỗi dòng chuyển thật phát đúng một sự kiện, gọi lại không phát; phiên bản đơn không đổi', async () => {
    const s = await ban(), bao = (key: string) => ({ doc_ref: s.sale_id, line_key: key, business_date: s.business_date });
    expect(await suKien(s.sale_id)).toEqual([]);
    expect((await k.ok(chuyen(s.sale_id, '2'))).version).toBe(s.version);
    expect(await suKien(s.sale_id)).toEqual([bao('2')]);
    await k.ok(chuyen(s.sale_id, '2'));
    expect(await suKien(s.sale_id)).toEqual([bao('2')]);
    await k.ok(chuyen(s.sale_id, '3'));
    expect(await suKien(s.sale_id)).toEqual([bao('2'), bao('3')]);
  });

  it('máy khác vừa chuyển xong cùng dòng: chờ, rồi thấy dòng đã chuyển, không lỗi và không phát lại', async () => {
    const s = await ban(), c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query('SELECT id FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2 FOR UPDATE', [A, s.sale_id])).rows[0].id;
      await c.query("INSERT INTO kiot_sale_chuyen_z (tenant_id, sale_id, line_key, created_by, created_by_name) VALUES ($1, $2, '2', 'may-khac', 'Máy khác')", [A, id]);
      const me = (await c.query('SELECT pg_backend_pid() AS p')).rows[0].p, r = chuyen(s.sale_id, '2').then((x) => x);
      await expect.poll(async () => (await pgq('SELECT count(*)::int AS n FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [me]))[0]!.n, { timeout: 5000 }).toBe(1);
      await c.query('COMMIT');
      expect([(await r).statusCode, await suKien(s.sale_id)]).toEqual([200, []]);
    } finally { await c.end(); }
  });

  it('hai máy cùng chuyển một dòng: một sự kiện; bị từ chối hoặc dòng đã ở bill Z từ lúc bán: không phát', async () => {
    const s = await ban();
    expect((await Promise.all([chuyen(s.sale_id, '2'), chuyen(s.sale_id, '2')])).map((r) => r.statusCode)).toEqual([200, 200]);
    expect((await suKien(s.sale_id)).length).toBe(1);
    expect((await chuyen(s.sale_id, '1')).statusCode).toBe(409);
    expect((await suKien(s.sale_id)).length).toBe(1);
    const z = await ban({ lines: [{ line_key: '1', item_id: AO, qty: '1' }, { line_key: '2', item_id: AO, qty: '1', is_gift: true, manual_reason: 'Khách quen', bill_z: true }] });
    await k.ok(chuyen(z.sale_id, '2'));
    expect(await suKien(z.sale_id)).toEqual([]);
  });
});
