// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:51 AM Johnny Chu - Chu Hoàng Anh] L3-MA-VACH-LO — quét mã vạch dán theo lô ở ô tìm hàng của quầy, qua API thật trên PostgreSQL thử.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_930_000 + (Date.now() % 9000) * 2, B = A + 1;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', KHO = '', SUA = '', BUT = '';
const luu = (o: Row, ten = 'ql') => k.goi(ten, 'POST', '/kiot/ma-vach-lo', o);
const quet = async (q: string, ten = 'tn') => (await k.ok(k.goi(ten, 'GET', `/kiot/ban-hang/hang?quay=${Q}&q=${encodeURIComponent(q)}`)) as Row).items as Row[];
const loi = async (o: Row, ten = 'ql') => { const r = await luu(o, ten); return [r.statusCode, r.json().error?.details?.field ?? r.json().error?.field ?? '']; };

beforeAll(async () => {
  k = await khung('kiotmvl', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `MV${k.RUN}`; KHO = `KM${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  SUA = await k.hang('ql', `SUA${k.RUN}`, KHO, '0'); BUT = await k.hang('ql', `BUT${k.RUN}`, KHO, '9');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: SUA, counted: '10', lots: [{ lot_no: 'L1', exp_date: day(20), qty: '4' }, { lot_no: 'L2', exp_date: day(-1), qty: '3' }] }] }));
  for (const [ma, so_lo, han] of [['LO-SUA-1', 'L1', day(20)], ['LO-SUA-1B', 'l1', day(20)], ['LO-SUA-2', 'L2', day(-1)], ['LO-SUA-9', 'L9', null]] as const) await k.ok(luu({ ma, item_id: SUA, so_lo, ...(han ? { han } : {}) }));
});
afterAll(() => k?.dong());

it('quét mã lô: ra đúng mặt hàng, đánh dấu khớp mã, kèm số lô, hạn, số ngày còn lại và tồn của lô ở kho của quầy; nhiều mã cùng một lô', async () => {
  const [x, ...them] = await quet('LO-SUA-1');
  expect([them, x]).toMatchObject([[], { item_id: SUA, exact: true, qty_available: '10', not_for_sale: false, lot: { lot_no: 'L1', exp_date: day(20), days_left: 20, qty: '4' } }]);
  expect((await quet('LO-SUA-1B'))[0]!.lot).toMatchObject({ exp_date: day(20), qty: '4' });
  await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: SUA, qty: '3' }], payments: [{ method: 'TM', amount: '300000' }] }));
  expect((await quet('LO-SUA-1'))[0]!.lot.qty).toBe('1');
});

it('lô đã quá hạn hoặc chưa có ở kho vẫn ra mặt hàng, nói rõ số ngày âm hoặc tồn lô bằng 0', async () => {
  expect([(await quet('LO-SUA-2'))[0]!.lot, (await quet('LO-SUA-9'))[0]!.lot]).toEqual([{ lot_no: 'L2', exp_date: day(-1), days_left: -1, qty: '3' }, { lot_no: 'L9', exp_date: null, days_left: null, qty: '0' }]);
});

it('mã lạ, mã gõ dở, mã đã ngừng dùng và cửa hàng khác: không ra; tìm theo mã hàng hay tên thì không kèm lô', async () => {
  expect([await quet('LO-LA'), await quet('LO-SUA')]).toEqual([[], []]);
  expect((await quet(`SUA${k.RUN}`)).map((x) => [x.item_id, 'lot' in x])).toEqual([[SUA, false]]);
  const m = await k.ok(luu({ ma: 'LO-NGUNG', item_id: SUA, so_lo: 'L1', han: day(20), dang_dung: false })) as Row;
  expect([m.id !== undefined, await quet('LO-NGUNG')]).toEqual([true, []]);
  expect(await pgq('SELECT count(*)::int AS n FROM kiot_ma_vach_lo WHERE tenant_id = $1', [B])).toEqual([{ n: 0 }]);
});

it('mã không được bán: vẫn báo là không được bán khi quét mã lô', async () => {
  await k.ok(luu({ ma: 'LO-BUT-1', item_id: BUT, so_lo: 'B1' }));
  await pgq('UPDATE kiot_hang_ban SET khong_ban = true WHERE tenant_id = $1 AND item_id = $2', [A, BUT]);
  expect((await quet('LO-BUT-1'))[0]).toMatchObject({ item_id: BUT, exact: true, not_for_sale: true });
});

it('khai sai: trùng mã lô, trùng mã hàng, mặt hàng lạ, không số lô không hạn, mã có khoảng trắng; thu ngân không khai được', async () => {
  const o = { ma: 'LO-MOI', item_id: SUA, so_lo: 'L1' };
  expect((await luu({ ...o, ma: 'LO-SUA-1' })).statusCode).toBe(409);
  const r = [await loi({ ...o, ma: `BUT${k.RUN}` }), await loi({ ...o, item_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV' }), await loi({ ma: 'LO-MOI', item_id: SUA }), await loi({ ...o, ma: 'LO MOI' })];
  expect(r.map((x) => x[0])).toEqual([400, 400, 400, 400]);
  expect((await luu(o, 'tn')).statusCode).toBe(403);
  await expect(pgq("INSERT INTO kiot_ma_vach_lo (tenant_id, ma, item_id) VALUES ($1, 'LO-TRONG', $2)", [A, SUA])).rejects.toThrow(/co_nghia/);
});
