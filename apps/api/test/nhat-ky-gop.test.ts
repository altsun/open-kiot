// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:31 PM Johnny Chu - Chu Hoàng Anh] P5-NK — đọc từng ngày và nhớ ngày đã qua phải ra đúng số như tính một lượt trên mọi thao tác bằng luật gốc ở kernel. Dữ liệu ngẫu nhiên có hạt giống, PostgreSQL thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { activityBand, activityBoard, daysBetween, placeActivity, summarizeActivity, vnDate, type ActivityEvent } from '@open-kiot/retail-kernel';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

type Row = Record<string, any>;
type Ev = ActivityEvent & { id: string; action: string };
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, GOP: typeof import('../src/nhat-ky/gop.js');
let seed = 20261227;
const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const NOW = Math.floor(Date.now() / 1000), TODAY = vnDate(NOW), back = (n: number) => vnDate(NOW - n * 86_400);
const report = async (quay: string, extra = ''): Promise<Row> => { const r = await env.req('GET', `/api/v1/kiot/nhat-ky?quay=${quay}${extra}`, A.key); expect(r.statusCode, r.body).toBe(200); return r.json().data; };

/** Luật gốc: mọi thao tác ghi trong [from, to] tính một lượt. */
async function oracle(from: string, to: string, branch: string, act?: string) {
  const counters = await q<{ code: string; branch: string; kho: string }>('SELECT code, chi_nhanh AS branch, kho FROM kiot_quay WHERE tenant_id = $1', [A.tenant]);
  const store = (kho?: string) => { const b = [...new Set(counters.filter((c) => c.kho === kho).map((c) => c.branch))]; return b.length === 1 ? b[0]! : null; };
  const rows = await q<Row>(`SELECT id::text, extract(epoch FROM created_at)::float8 AS at, actor, action, result_ok, after_data->'input' AS i FROM audit_logs WHERE tenant_id = $1 AND actor_kind = 'user' AND NOT dry_run
    AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $2::date AND $3::date ORDER BY audit_logs.id`, [A.tenant, from, to]);
  const list = rows.flatMap((r): Ev[] => {
    const b = { id: r.id, actor: r.actor, branch: counters.find((c) => c.code === r.i?.quay)?.branch ?? store(r.i?.kho) };
    return r.action === 'kiot.activity.track' ? r.i.events.map((e: Row) => ({ ...b, at: Math.round(r.at - e.ago), action: e.type, device: r.i.device, order: false })) : [{ ...b, at: Math.round(r.at), action: r.action, device: null, order: r.result_ok && r.action === 'kiot.sale.confirm' }];
  });
  const all = placeActivity(list) as Ev[], mine = all.filter((e) => e.branch === branch), board = activityBoard(all), s = summarizeActivity(mine, daysBetween(from, to)), counts: Row = {};
  for (const e of mine) counts[e.action] = (counts[e.action] ?? 0) + 1;
  const picked = mine.filter((e) => !act || e.action === act).sort((a, b) => b.at - a.at);
  return { summary: { ...s, last_order_at: s.last_order_at && new Date(s.last_order_at * 1000).toISOString(), by_day: s.by_day.reverse() }, board: board.map((b) => ({ ...b, mine: b.branch === branch })), band: activityBand(board, branch), unplaced: all.filter((e) => e.branch === null).length,
    counts, total: picked.length, times: picked.slice(0, 200).map((e) => new Date(e.at * 1000).toISOString()), devices: picked.slice(0, 200).filter((e) => e.device).length };
}
const seen = (r: Row) => ({ summary: r.summary, board: r.board, band: r.band, unplaced: r.unplaced, counts: Object.fromEntries(r.log.counts.map((c: Row) => [c.action, c.count])), total: r.log.total, times: r.log.rows.map((x: Row) => x.at), devices: r.log.rows.filter((x: Row) => x.device).length });
const same = async (quay: string, branch: string, from: string, to: string, act?: string) => expect(seen(await report(quay, `&from=${from}&to=${to}${act ? `&act=${act}` : ''}`)), `${quay} ${from} ${to} ${act}`).toEqual(await oracle(from, to, branch, act));

beforeAll(async () => {
  env = await openShops('kiotnkg', [1_640_000 + (Date.now() % 9000)], 'CN01'); [A] = env.shops as [Shop];
  GOP = await import('../src/nhat-ky/gop.js');
  await q(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, 'G2', 'Quầy', 'KG2', 'CN02', 't'), ($1, 'G3', 'Quầy', 'KCHUNG', 'CN02', 't'), ($1, 'G4', 'Quầy', 'KCHUNG', 'CN03', 't')`, [A.tenant]);
  const rows = Array.from({ length: 2500 }, (_, i) => {
    const kind = rnd(10), quay = ['G2', 'G3', 'G4', A.quay, 'LA'][rnd(5)], burst = Math.floor(i / 25); // từng cụm thao tác sát nhau, có cụm vắt qua nửa đêm
    const at = NOW - 60 - Math.floor((burst * 10.4 * 86_400) / 100) - rnd(5400), input = kind < 4 ? { quay } : kind < 7 ? { quay, device: ['pc', 'tablet', 'mobile'][rnd(3)], events: Array.from({ length: 1 + rnd(4) }, () => ({ type: ['order_print', 'product_search'][rnd(2)], ago: rnd(4) ? rnd(600) : rnd(86_400) })) } : kind < 8 ? { kho: ['KG2', 'KCHUNG'][rnd(2)] } : { name: 'x' };
    return { actor: `user:g${rnd(6)}`, action: kind < 4 ? 'kiot.sale.confirm' : kind < 7 ? 'kiot.activity.track' : 'kiot.customer.create', ok: rnd(8) > 0, at, input };
  });
  await q(`INSERT INTO audit_logs (tenant_id, actor, actor_kind, action, object_type, after_data, result_ok, created_at) SELECT $1, r->>'actor', 'user', r->>'action', 'x', jsonb_build_object('input', r->'input'), (r->>'ok')::boolean, to_timestamp((r->>'at')::float8) FROM jsonb_array_elements($2::jsonb) r`, [A.tenant, JSON.stringify(rows)]);
});
afterAll(() => env?.server.close());

describe('P5-NK gộp theo ngày', () => {
  it('ra đúng số như tính một lượt: mọi chi nhánh, khoảng dài và ngắn, có lọc và không, lần đầu và lần đã nhớ', async () => {
    GOP.forgetDays();
    for (let lan = 0; lan < 2; lan++) {
      for (const [quay, branch] of [['G2', 'CN02'], ['G4', 'CN03'], [A.quay, 'CN01']] as const) for (const [from, to] of [[back(12), TODAY], [back(7), back(2)], [back(3), back(3)]] as const) await same(quay, branch, from, to);
      await same('G2', 'CN02', back(12), TODAY, 'order_print'); await same('G4', 'CN03', back(12), TODAY, 'kiot.customer.create');
    }
  });
  it('quầy chuyển sang chi nhánh khác: số đã nhớ được tính lại; thao tác mới có ngay', async () => {
    await same('G2', 'CN02', back(12), TODAY);
    await q(`UPDATE kiot_quay SET chi_nhanh = 'CN03' WHERE tenant_id = $1 AND code = 'G3'`, [A.tenant]);
    await same('G2', 'CN02', back(12), TODAY); await same('G4', 'CN03', back(12), TODAY);
    const before = (await report(A.quay)).summary.orders; await A.sell();
    expect((await report(A.quay)).summary.orders).toBe(before + 1);
  });
});
