// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — phiếu chuyển kho làm lại đi sang Kế toán: đợt xuất trước báo huỷ, đợt sau là chứng từ mới. HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 2_080_000 + (Date.now() % 9000), T = String(ID);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, X = '', K1 = '', K2 = '';
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
interface P { transfer_ref: string; transfer_no: string; doc_date: string }
const ship = (): Promise<P> => k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho', { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '10' }] }));
const step = (what: string, p: P, ten = 'ql', body: object = {}) => k.ok(k.goi(ten, 'POST', `/kiot/chuyen-kho/${what}`, { transfer_ref: p.transfer_ref, ...body }));
const sync = async (n = 2) => { for (let i = 0; i < n; i++) { await pump(T); await skipWait(T); await deliver(T); } };
const legs = async (p: P) => Object.fromEntries((await deliveries(T)).filter((d) => d.doc_ref.startsWith(p.transfer_ref)).map((d) => [d.doc_ref.slice(p.transfer_ref.length) || 'out', [d.version, d.status, (d.payload?.lines as { qty: number }[] | undefined)?.[0]?.qty]]));

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  const q = { tenant: ID, role: 'kiot_quan_ly' as const, them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] };
  k = await khung('kiotkcl', { ql: q, qlb: q });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`]; await k.quay(ID, `A${k.RUN}`, K1, 'CN1'); await k.quay(ID, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '1000');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_chuyen_lai_0000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });

it('quay lại chờ duyệt rồi xuất lại: chứng từ đợt đầu báo huỷ, đợt sau mã riêng với số mới, lần nhận chờ đúng đợt đó; đối soát ngày không lệch', async () => {
  const p = await ship(); await sync();
  await step('bo-xuat', p); await sync();
  expect([await legs(p), fake.cancels]).toEqual([{ out: [1, 'cancelled', 10] }, [p.transfer_ref]]);
  await step('sua', p, 'ql', { version: 2, from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '7' }] });
  await step('duyet-xuat', p, 'qlb'); await step('nhan', p); await sync();
  expect(await legs(p)).toEqual({ out: [1, 'cancelled', 10], ':xuat:2': [1, 'posted', 7], ':nhan:1': [1, 'posted', 7] });
  const d = (await deliveries(T)).find((x) => x.doc_ref === `${p.transfer_ref}:xuat:2`)!; expect(d.payload).toMatchObject({ docType: 'transfer', leg: 'out', docNo: p.transfer_no, docDate: p.doc_date, branchCode: 'CN1', toBranchCode: 'CN2' });
  const nhap = await ship(); await step('bo-xuat', nhap); await sync(); // còn là nháp: không chờ chứng từ nào
  expect(await legs(nhap)).toEqual({ out: [1, 'cancelled', undefined] });
  const r = await k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${p.doc_date}`)); expect([r.ok, r.differences]).toEqual([true, []]);
});

it('khôi phục phiếu bị từ chối: chứng từ cũ đã huỷ, đầu xuất và lần nhận mới; huỷ phiếu thì huỷ hết', async () => {
  const p = await ship(); await sync(); await step('tu-choi', p); await step('khoi-phuc', p); await sync();
  expect(await legs(p)).toEqual({ out: [1, 'cancelled', 10], ':xuat:2': [1, 'posted', 10], ':nhan:1': [1, 'posted', 10] });
  await step('huy', p); await sync();
  expect(Object.values(await legs(p)).map((x) => (x as unknown[])[1])).toEqual(['cancelled', 'cancelled', 'cancelled']);
});
