// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:53 AM Johnny Chu - Chu Hoàng Anh] L3-BAN-CHUONG-TRINH — bản chương trình khuyến mại đi theo đơn: mã, số bản, mã băm lúc bán (open-pos react/packages/pos-core/src/promo/policyRefs.ts:21-45).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_950_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '', BUT = '';
const luu = (body: Row) => k.goi('ql', 'POST', '/kiot/khuyen-mai', { active: true, ...body });
const dong = (item_id: string, qty = '1', line_key = '1') => ({ line_key, item_id, qty });
const gia = (lines: Row[], promo: Row): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo }));
const ban = (lines: Row[], tong: string, promo: Row) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: tong }], promo });

beforeAll(async () => {
  k = await khung('kiotkmb', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `KB${k.RUN}`; await k.quay(A, Q, `KH${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '100'); BUT = await k.hang('ql', `BUT${k.RUN}`, `KH${k.RUN}`, '100');
});
afterAll(() => k?.dong());

it('đơn ghi mã, số bản, mã băm của từng chương trình đã áp, mỗi chương trình một lần; sửa chương trình thì đơn mới mang bản mới, đơn cũ giữ bản cũ; chỉ đổi tên thì băm không đổi', async () => {
  const o: Row = { code: 'BAN1', kind: 'percent', allow_stack: true, rules: [{ type: 'percent', item_id: AO, pct: '10' }, { type: 'percent', item_id: BUT, pct: '10' }] }, p = await k.ok(luu({ ...o, name: 'Một' }));
  const q = await k.ok(luu({ code: 'BAN2', name: 'Ba', kind: 'percent', allow_stack: true, rules: [{ type: 'percent', item_id: AO, pct: '5' }] }));
  const lap = async (): Promise<Row[]> => { const g = await gia([dong(AO), dong(BUT, '1', '2')], { selected: [`discount:${p.id}:AO${k.RUN}`, `discount:${p.id}:BUT${k.RUN}`, `discount:${q.id}:AO${k.RUN}`] });
    const s = await k.ok(ban([dong(AO), dong(BUT, '1', '2')], g.totals.total, { selected: g.promo.selected, fingerprint: g.promo.fingerprint })); don.push(s.sale_id); return doc(s.sale_id); };
  const don: string[] = [], doc = async (id: string): Promise<Row[]> => (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${id}`))).policy_refs, HASH = expect.stringMatching(/^[0-9a-f]{64}$/);
  const a = await lap();
  expect([...a].sort((x, y) => (x.key < y.key ? -1 : 1))).toEqual([{ key: 'BAN1', version: 1, hash: HASH }, { key: 'BAN2', version: 1, hash: HASH }]);
  await k.ok(luu({ ...o, id: p.id, version: 1, name: 'Hai' }));
  const b = await lap(), cua = (x: Row[]) => x.find((r) => r.key === 'BAN1')!;
  expect([cua(b).version, cua(b).hash === cua(a).hash]).toEqual([2, true]);
  await k.ok(luu({ ...o, id: p.id, version: 2, name: 'Hai', rules: [{ type: 'percent', item_id: AO, pct: '20' }, { type: 'percent', item_id: BUT, pct: '10' }] }));
  const c = await lap();
  expect([cua(c).version, cua(c).hash === cua(a).hash, await doc(don[0]!)]).toEqual([3, false, a]);
  const khong = await k.ok(ban([dong(AO)], '100000', {}));
  expect(await doc(khong.sale_id)).toEqual([]);
});

it('CSDL: số bản và mã băm đi cùng nhau; dòng đã ghi không sửa được', async () => {
  await expect(pgq('UPDATE kiot_sale_khuyen_mai SET program_version = 9 WHERE tenant_id = $1', [A])).rejects.toThrow();
  expect(await pgq("SELECT conname FROM pg_constraint WHERE conname = 'kiot_sale_khuyen_mai_ban'")).toHaveLength(1);
});
