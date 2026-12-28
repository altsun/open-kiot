// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L2-MOC-BOT — mốc của bot khi hai giao dịch đan nhau: việc có id nhỏ mà commit sau vẫn tới được bot. Hai kết nối PostgreSQL thật, bot hỏi qua API.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDbUrl } from '../../../tests/csdl-test.js';
import { khung, pgq } from './quy-khung.js';

const A = 2_040_000 + (Date.now() % 9000), B = A + 10_000;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, SKU = '', n = 0;
const mo: pg.Client[] = [];
/** Một giao dịch của cửa hàng đang giữ khoá đơn; `ghi` ghi thêm một việc, trả id của việc. */
async function giu(don: Row, tenant = A) {
  const c = new pg.Client({ connectionString: testDbUrl() });
  await c.connect(); mo.push(c);
  await c.query('BEGIN'); await c.query('SELECT id FROM kiot_online_order WHERE id = $1 FOR UPDATE', [don.id]);
  const ghi = async (kind: string): Promise<number> => (await c.query("INSERT INTO kiot_online_event (tenant_id, online_id, kind, side, actor) VALUES ($1, $2, $3, 'shop', 'test') RETURNING id::int AS id", [tenant, don.id, kind])).rows[0].id;
  return { ghi, xong: () => c.query('COMMIT'), bo: () => c.query('ROLLBACK') };
}
const dangGhi = async (don: Row, kind: string, tenant = A) => { const g = await giu(don, tenant); return { ...g, id: await g.ghi(kind) }; };
const gui = (them: Row = {}, ten = 'bot') => k.ok(k.goi(ten, 'POST', '/kiot/don-online/bot/don', { external_ref: `M-${k.RUN}-${++n}`, source: 'fb', branch: 'CN1', customer_name: 'Lan', phone: '0911222333', lines: [{ sku: SKU, name: 'Hàng', qty: '1' }], ...them }));
const don = async (ten = 'bot'): Promise<Row> => (await gui({}, ten)).order;
const moi = (since: string, ten = 'bot'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/don-online/bot/moi?since=${since}&limit=200`));
const kinds = (r: Row) => r.events.map((e: Row) => e.kind);

beforeAll(async () => {
  k = await khung('kiotmoc', { ql: { tenant: A, role: 'kiot_quan_ly' }, bot: { tenant: A, role: 'kiot_thu_ngan', them: ['kiot:don-online-bot'] }, botb: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:don-online-bot'] } });
  SKU = `MC${k.RUN}`;
  await k.quay(A, `MA${k.RUN}`, `KM${k.RUN}`, 'CN1'); await k.quay(B, `MB${k.RUN}`, `KM${k.RUN}`, 'CN1');
  await k.hang('ql', SKU, `KM${k.RUN}`, '1');
});
afterAll(async () => { for (const c of mo) await c.end(); await k?.dong(); });

describe('L2-MOC-BOT mốc theo thứ tự commit', () => {
  it('việc có id nhỏ hơn mà commit sau: bot đọc qua việc kia rồi vẫn nhận được, đúng một lần', async () => {
    const a = await don(), b = await don(), goc = (await moi('0')).cursor;
    const cham = await dangGhi(a, 'cham'), nhanh = await dangGhi(b, 'nhanh');
    expect(cham.id).toBeLessThan(nhanh.id);
    await nhanh.xong();
    const p1 = await moi(goc);
    expect(kinds(p1)).toEqual(['nhanh']); // việc còn đang ghi thì chưa thấy
    await cham.xong();
    const p2 = await moi(p1.cursor);
    expect(kinds(p2)).toEqual(['cham']);
    expect(await moi(p2.cursor)).toEqual({ events: [], cursor: p2.cursor, more: false });
    expect(kinds(await moi(goc))).toEqual(['nhanh', 'cham']);
  });

  it('giao dịch bỏ dở không để lại lỗ làm bot dừng; việc của cửa hàng khác không chờ nhau', async () => {
    const a = await don(), b = await don('botb'), goc = (await moi('0')).cursor, gocB = (await moi('0', 'botb')).cursor;
    const dang = await dangGhi(a, 'dang'), kia = await dangGhi(b, 'kia', B);
    await kia.xong();
    expect(kinds(await moi(gocB, 'botb'))).toEqual(['kia']);
    await dang.bo();
    await (await dangGhi(a, 'sau')).xong();
    expect(kinds(await moi(goc))).toEqual(['sau']);
  });

  it('bot gửi lại đơn kèm tin mới phải chờ việc đang ghi trên đơn đó, để mốc đã xem không vượt việc chưa commit', async () => {
    const ref = `MR-${k.RUN}`, a = (await gui({ external_ref: ref })).order, dang = await giu(a);
    const lai = gui({ external_ref: ref, messages: [{ id: 'm1', at: '2026-12-28T01:00:00Z', sender: 'customer', text: 'còn hàng không' }] }).then(() => 'xong');
    expect(await Promise.race([lai, new Promise((r) => setTimeout(() => r('chờ'), 700))])).toBe('chờ');
    await dang.ghi('dang'); await dang.xong();
    expect(await lai).toBe('xong');
    const ids = (await pgq('SELECT kind FROM kiot_online_event WHERE online_id = $1 ORDER BY id', [a.id])).map((r) => r.kind);
    expect(ids).toEqual(['created', 'dang', 'messages']);
  });
});
