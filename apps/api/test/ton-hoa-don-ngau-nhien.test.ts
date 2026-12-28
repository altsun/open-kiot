// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:48 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — dãy bước ngẫu nhiên có hạt giống: bán, tặng quà Z, trả, đơn chờ tiền, gửi hỏng đủ kiểu, hỏi tồn xen giữa, Kế toán nhập thêm. Số ở quầy luôn bằng số tính tay. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan, type Fault } from './gia-lap/ke-toan-gia.js';
import { SoKhoGia } from './gia-lap/so-kho-gia.js';
import { connect, pump, skipWait } from './gia-lap/cua-hang.js';
import { khung, pgq } from './quy-khung.js';

const A = 2_050_000 + (Date.now() % 9000), T = String(A), SEED = Number(process.env.KIOT_SEED || 20261228);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, so: SoKhoGia, Q = '', KHO = '';
beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiottn', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `Q${k.RUN}`; KHO = `K${k.RUN}`; await k.quay(A, Q, KHO, 'CN1');
  fake = await new FakeKetoan().start(); so = new SoKhoGia(fake); await connect(T, fake.url, 'kt_ton_z_ngau_nhien_0000');
}, 180_000);
afterAll(async () => { await k?.dong(); await fake?.stop(); });

it('120 bước ngẫu nhiên: số có hoá đơn và phần Z ở quầy luôn đúng, đơn được nhận hay bị chặn đúng luật', async () => {
  const { deliverShop } = await import('../src/ke-toan/gui.js'), { pullShop } = await import('../src/ke-toan/keo-ve.js');
  let s = SEED;
  const rnd = (n: number) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 2 ** 32) * n); };
  const sku = `RW${k.RUN}`, item = await k.hang('ql', sku, KHO, '60'), mua = await k.hang('ql', `MU${k.RUN}`, KHO, '1000');
  so.nhap(sku, 60, 25); so.nhap(`MU${k.RUN}`, 1000);
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ton-hoa-don', { chi_nhanh: 'CN1', enabled: true })); await pullShop(T);
  let kiot = 60, tong = 60, z = 25; // tong, z: số Kế toán SẼ có khi mọi đơn đã ghi, tính theo phần nhập mà quầy đã biết
  let choNhap = { tong: 0, z: 0 };
  const don: { no: string; con: number }[] = [], cho: { id: string; thuong: number }[] = [], dem: Record<string, number> = {}, vet: string[] = [];
  const co = () => tong - Math.max(z, 0);
  const moc = async () => String((await pgq('SELECT hoi_luc::text AS l FROM kiot_ton_hoa_don WHERE tenant_id = $1 AND item_id = $2', [A, item]))[0]!.l);
  const ban = async (thuong: number, qua: number, qr = false) => {
    const lines = [{ line_key: 'M', item_id: mua, qty: '1' }, ...(thuong ? [{ line_key: '1', item_id: item, qty: String(thuong) }] : []), ...(qua ? [{ line_key: 'Z', item_id: item, qty: String(qua), is_gift: true, manual_reason: 'Khách quen', bill_z: true }] : [])];
    const r = await k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: qr ? 'QR' : 'TM', amount: String(100000 * (1 + thuong)) }], ...(qr ? { qr_wait: true } : {}) });
    const nen = thuong + qua > kiot ? 'STOCK_INSUFFICIENT' : thuong > co() ? 'INVOICED_STOCK_SHORT' : 'ok', la = r.statusCode < 300 ? 'ok' : r.json().error?.details?.code ?? r.body;
    expect(la, vet.join(' ')).toBe(nen);
    dem[nen] = (dem[nen] ?? 0) + 1;
    if (nen !== 'ok') return;
    kiot -= thuong + qua; tong -= thuong + qua; z -= qua;
    const d = r.json().data;
    if (qr) cho.push({ id: d.sale_id, thuong }); else if (thuong) don.push({ no: d.sale_no, con: thuong });
  };
  let luc = await moc();
  for (let i = 0; i < 120; i++) {
    const v = rnd(12);
    vet.push(String(v));
    if (v < 3) await ban(1 + rnd(5), 0);
    else if (v === 3) await ban(rnd(3), 1 + rnd(3));
    else if (v === 4) await ban(Math.max(co() + 1, 1), 0); // hơn đúng 1 so với phần có hoá đơn
    else if (v === 5) await ban(1 + rnd(2), 0, true);
    else if (v === 6 && cho.length) { const c = cho.shift()!; await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${c.id}/huy`, { reason: 'Khách bỏ' })); kiot += c.thuong; tong += c.thuong; }
    else if (v === 7 && don.length) {
      const d = don[rnd(don.length)]!, q = 1 + rnd(d.con);
      await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, refund_method: 'TM', reason: 'Khách đổi ý', sale_no: d.no, lines: [{ line_key: '1', qty: String(q) }] }));
      kiot += q; tong += q; d.con -= q; if (!d.con) don.splice(don.indexOf(d), 1);
    } else if (v === 8) { const n = 1 + rnd(4), nz = rnd(n + 1); so.nhap(sku, n, nz); choNhap = { tong: choNhap.tong + n, z: choNhap.z + nz }; }
    else if (v === 9) { fake.faults = [(['ok', 'cho-duyet', 'chet-sau', 'chet-truoc', '500-sau'] as Fault[])[rnd(5)]!]; await pump(T); await skipWait(T); await deliverShop(T); fake.faults = []; }
    else if (v > 9) {
      if (rnd(3)) await pump(T);
      await pgq("UPDATE kiot_ton_hoa_don_lan SET hoi_luc = hoi_luc - interval '10 minutes' WHERE tenant_id = $1", [A]);
      await pullShop(T);
      const moi = await moc();
      if (moi !== luc) { luc = moi; tong += choNhap.tong; z += choNhap.z; choNhap = { tong: 0, z: 0 }; dem.moi = (dem.moi ?? 0) + 1; } else dem.giu = (dem.giu ?? 0) + 1;
    }
    const x = (await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/ton-hoa-don?quay=${Q}&ids=${item}`))).items[0];
    expect([x.invoiced, x.z], `hạt ${SEED}, bước ${i}: ${vet.join(' ')}`).toEqual([String(co()), String(Math.max(z, 0))]);
  }
  for (const x of ['ok', 'INVOICED_STOCK_SHORT', 'moi', 'giu']) expect(dem[x] ?? 0, `${x}: ${JSON.stringify(dem)}`).toBeGreaterThan(0); // dãy bước có đi qua đủ các nhánh
}, 300_000);
