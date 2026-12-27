// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:07 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — số mới nhất của hàng trong giỏ qua API thật: cùng số với tìm hàng, mã ngừng bán vắng mặt, cùng cửa quyền với tìm hàng.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 985000 + (Date.now() % 4000), B = A + 5000;
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '', MU = '';
const now = (ten: string, ids: string, quay = Q) => k.goi(ten, 'GET', `/kiot/ban-hang/hang-moi?quay=${quay}&ids=${ids}`);

beforeAll(async () => {
  k = await khung('kiothm', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, ngoai: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CNKHAC'] }, thieu: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-lap'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `HM${k.RUN}`;
  await k.quay(A, Q, `KH${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '7');
  MU = await k.hang('ql', `MU${k.RUN}`, `KH${k.RUN}`, '3');
});
afterAll(() => k?.dong());

it('cùng tồn, ĐVT, giá, thuế với tìm hàng; hỏi nhiều mã một lần; tồn vừa đổi thì thấy ngay', async () => {
  const [ao] = (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/hang?quay=${Q}&q=AO${k.RUN}`))).items;
  const r = (await k.ok(now('tn', `${MU},${AO}`))).items;
  expect(r.map((x: { item_id: string }) => x.item_id).sort()).toEqual([AO, MU].sort());
  expect(r.find((x: { item_id: string }) => x.item_id === AO)).toEqual({ ...ao, exact: true });
  expect(ao.qty_available).toBe('7');
  await pgq('UPDATE kiot_stock_balance SET qty_base = 2 WHERE item_id = $1', [AO]);
  expect((await k.ok(now('tn', AO))).items[0].qty_available).toBe('2');
});
it('mã ngừng bán hoặc không có thì vắng mặt; quá 100 mã hay mã sai dạng thì từ chối', async () => {
  await pgq("UPDATE cc_items SET status = 'retired', retired_at = now() WHERE id = $1", [MU]);
  expect((await k.ok(now('tn', `${MU},${AO},${'0'.repeat(26)}`))).items.map((x: { item_id: string }) => x.item_id)).toEqual([AO]);
  expect((await now('tn', Array.from({ length: 101 }, (_, i) => String(i).padStart(26, '0')).join(','))).statusCode).toBe(400);
  for (const xau of ['', `${AO},`, `${AO};${MU}`, 'abc']) expect((await now('tn', encodeURIComponent(xau))).statusCode).toBe(400);
});
it('chi nhánh khác, thiếu quyền, cửa hàng khác: không xem được', async () => {
  expect((await now('ngoai', AO)).statusCode).toBe(403);
  expect((await now('thieu', AO)).statusCode).toBe(403);
  expect((await now('khac', AO)).statusCode).toBeGreaterThanOrEqual(403);
});
