// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:07 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — duyệt hàng theo nhóm qua API thật trên PostgreSQL thử: cây nhóm, nhóm chủ chọn cho hiện, năm danh sách, phạm vi quầy.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_340_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>, S1 = '', S2 = '', T = '', V = '', H = '';
const xem = (q = '', ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/ban-hang/theo-nhom?quay=A${k.RUN}${q}`));
const ma = (r: Row) => r.items.map((x: Row) => x.item_id);
const nhom = (ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/ban-hang/nhom-hang?quay=A${k.RUN}`));
const ban = (quay: string, item: string, qty: string, over: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: quay + k.RUN, lines: [{ line_key: 'a', item_id: item, qty }], payments: [{ method: 'TM', amount: `${Number(qty) * 100000}` }], ...over }));
const lui = (s: Row, n: number) => pgq('UPDATE kiot_sale SET business_date = $3 WHERE tenant_id = $1 AND doc_ref = $2', [A, s.sale_id, day(n)], true);
const chon = (chosen: string[], ten = 'ql', branch = 'CN1') => k.goi(ten, 'PUT', '/kiot/cai-dat/nhom-hien', { branch, chosen });

beforeAll(async () => {
  k = await khung('kiotdm', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:cau-hinh-xem'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, ngoai: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  const K = `K${k.RUN}`;
  await k.quay(A, `A${k.RUN}`, K, 'CN1'); await k.quay(A, `B${k.RUN}`, `KB${k.RUN}`, 'CN2');
  S1 = await k.hang('ql', `S1${k.RUN}`, K, '60'); S2 = await k.hang('ql', `S2${k.RUN}`, K, '40'); T = await k.hang('ql', `T${k.RUN}`, K, '20'); V = await k.hang('ql', `V${k.RUN}`, K, '99'); H = await k.hang('ql', `H${k.RUN}`, K, '0');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: `KB${k.RUN}`, lines: [{ item_id: T, counted: '50' }] }));
  await pgq("INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES ($1, 'group', 'SUA', 'Sữa', 't'), ($1, 'group', 'TA', 'Bỉm tã', 't'), ($1, 'group', 'RONG', 'Chưa có hàng', 't')", [A]);
  await pgq("INSERT INTO cc_categories (tenant_id, kind, code, name, parent_id, created_by) SELECT $1, 'group', 'BOT', 'Sữa bột', id, 't' FROM cc_categories WHERE tenant_id = $1 AND code = 'SUA'", [A]);
  for (const [id, g] of [[S1, 'BOT'], [S2, 'SUA'], [T, 'TA'], [V, 'SUA'], [H, 'TA']]) await pgq('UPDATE cc_items SET category_id = (SELECT id FROM cc_categories WHERE tenant_id = $1 AND code = $3) WHERE tenant_id = $1 AND id = $2', [A, id, g], true);
  await pgq('UPDATE kiot_hang_ban SET khong_ban = true WHERE tenant_id = $1 AND item_id = $2', [A, V], true);
});
afterAll(() => k?.dong());

it('cây nhóm: nhóm cha đếm cả hàng của nhóm con, nhóm chưa có hàng không hiện; chủ chọn nhóm nào thì quầy chi nhánh đó chỉ thấy nhóm ấy, bỏ chọn hết thì thấy lại cả', async () => {
  const all = [['TA', null, 2, 2], ['SUA', null, 2, 3], ['BOT', 'SUA', 1, 1]], gon = async () => { const r = await nhom(); return [r.groups.map((g: Row) => [g.code, g.parent, g.count, g.total]), r.chosen]; };
  expect(await gon()).toEqual([all, []]);
  expect((await chon(['BOT'])).statusCode).toBe(200);
  expect(await gon()).toEqual([[['BOT', null, 1, 1]], ['BOT']]);
  const cai = await k.ok(k.goi('ql', 'GET', '/kiot/cai-dat/nhom-hien'));
  expect([cai.items, cai.groups.map((g: Row) => g.code)]).toEqual([[{ branch: 'CN1', chosen: ['BOT'] }, { branch: 'CN2', chosen: [] }], ['TA', 'SUA', 'BOT']]);
  await k.ok(chon([])); expect(await gon()).toEqual([all, []]);
});
it('chọn nhóm hiện: mã lạ, chi nhánh lạ, thu ngân đều bị từ chối, lựa chọn cũ giữ nguyên', async () => {
  await k.ok(chon(['TA']));
  expect((await chon(['TA', 'LA'])).json().error).toMatchObject({ details: { code: 'GROUP_UNKNOWN', groups: ['LA'] } });
  expect([(await chon([], 'ql', 'CN9')).statusCode, (await chon([], 'tn')).statusCode]).toEqual([404, 403]);
  expect((await nhom()).chosen).toEqual(['TA']); await k.ok(chon([]));
});
it('hàng của nhóm: tồn nhiều đứng trước, gồm nhóm con, chia trang; hàng không được bán không có; cùng tồn, ĐVT, giá với tìm hàng', async () => {
  const r = await xem('&filter=all');
  expect([ma(r), r.total]).toEqual([[S1, S2, T, H], 4]);
  expect(ma(await xem('&filter=all&group=SUA'))).toEqual([S1, S2]); expect(ma(await xem('&filter=all&group=BOT'))).toEqual([S1]); expect((await xem('&filter=all&group=LA')).total).toBe(0);
  const p2 = await xem('&filter=all&per_page=3&page=2'); expect([ma(p2), p2.total, p2.page]).toEqual([[H], 4, 2]);
  const [tim] = (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/hang?quay=A${k.RUN}&q=S1${k.RUN}`))).items;
  expect(r.items[0]).toEqual({ ...tim, exact: false });
});
it('mặc định là hàng chiến lược: chỉ mặt hàng thuộc nhóm chiến lược đang dùng; dưới 24 tháng theo danh sách đã khai', async () => {
  expect((await xem()).total).toBe(0);
  await k.ok(k.goi('ql', 'POST', '/kiot/nhom-chien-luoc', { ma: `CL${k.RUN}`, ten: 'Đẩy bán' }));
  await pgq('UPDATE kiot_hang_ban SET nhom_cl = $3 WHERE tenant_id = $1 AND item_id = $2', [A, T, `CL${k.RUN}`], true);
  expect([ma(await xem()), ma(await xem('&group=SUA'))]).toEqual([[T], []]);
  await pgq('UPDATE kiot_nhom_chien_luoc SET ngung = true WHERE tenant_id = $1', [A], true); expect((await xem()).total).toBe(0);
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hang-duoi-24', { add: [`S2${k.RUN}`], remove: [] }));
  expect(ma(await xem('&filter=under_24m'))).toEqual([S2]);
});
it('bán chạy và tồn lâu: đếm theo chi nhánh của quầy, không đếm quà và đơn huỷ; mốc ngày tính từ 0 giờ; hàng vừa bán không nằm trong tồn lâu', async () => {
  expect((await xem('&filter=idle_stock')).items.map((x: Row) => [x.item_id, x.idle_days, x.stock_value])).toEqual([[S1, null, '6000000'], [S2, null, '4000000'], [T, null, '2000000']]);
  await ban('A', S2, '3'); await lui(await ban('A', S1, '5'), -6); await lui(await ban('A', S1, '4'), -8); await ban('B', T, '30');
  await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${(await ban('A', T, '2', { payments: [{ method: 'QR', amount: '200000' }], qr_wait: true })).sale_id}/huy`, { reason: 'khách không chuyển' }));
  await ban('A', S2, '1', { lines: [{ line_key: 'a', item_id: S2, qty: '1' }, { line_key: 'q', item_id: S1, qty: '9', is_gift: true, manual_reason: 'tặng' }] }).then((s) => lui(s, -1));
  const chay = async (p: string) => { const r = await xem(`&filter=best_selling&period=${p}`); return [r.period, r.items.map((x: Row) => [x.item_id, x.qty_sold, x.revenue])]; };
  expect(await chay('today')).toEqual(['today', [[S2, '3', '300000']]]);
  expect(await chay('7days')).toEqual(['7days', [[S1, '5', '500000'], [S2, '4', '400000']]]);
  expect(await chay('la')).toEqual(['30days', [[S1, '9', '900000'], [S2, '4', '400000']]]);
  const lau = async (q: string) => { const r = await xem(`&filter=idle_stock${q}`); return [r.period, r.items.map((x: Row) => [x.item_id, x.idle_days])]; };
  expect(await lau('&period=idle7')).toEqual(['idle7', [[T, null]]]);
  expect(await lau('&period=idle3&group=SUA')).toEqual(['idle3', []]);
});
it('chi nhánh khác, cửa hàng khác không xem được hàng của quầy này; bộ lọc lạ bị từ chối', async () => {
  const ma2 = async (path: string, ten: string) => (await k.goi(ten, 'GET', `/kiot/ban-hang/${path}?quay=A${k.RUN}`)).statusCode;
  expect([await ma2('theo-nhom', 'ngoai'), await ma2('nhom-hang', 'ngoai')]).toEqual([403, 403]);
  expect(await ma2('theo-nhom', 'khac')).toBeGreaterThanOrEqual(400); expect(await ma2('nhom-hang', 'khac')).toBeGreaterThanOrEqual(400);
  expect((await k.goi('tn', 'GET', `/kiot/ban-hang/theo-nhom?quay=A${k.RUN}&filter=la`)).statusCode).toBe(400);
});
