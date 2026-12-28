// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:42 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — tồn có hoá đơn và phần Z lấy từ Kế toán: hiện ở quầy, chặn bán quá phần có hoá đơn, không trừ hai lần. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Kỳ vọng theo bảng kiểm thử của phiếu NT-BH-122 (open-ketoan@e387cf7f4:docs/nghiem-thu/ban-hang/NT-BH-122-ton-theo-loai-may-ban.md §3).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { SoKhoGia } from './gia-lap/so-kho-gia.js';
import { connect, pump, skipWait } from './gia-lap/cua-hang.js';
import { khung, pgq } from './quy-khung.js';

const A = 2_030_000 + (Date.now() % 9000), T = String(A);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, so: SoKhoGia, Q = '', Q2 = '', KHO = '', ZQ = '', n = 0;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop, pull: typeof import('../src/ke-toan/keo-ve.js').pullShop;
const dong = (item: string, qty: string, key = '1', them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const quaZ = (item: string, qty: string) => dong(item, qty, 'Z', { is_gift: true, manual_reason: 'Khách quen', bill_z: true });
const tien = (lines: Row[]) => String(100000 * lines.reduce((t, l) => t + (l.is_gift ? 0 : Number(l.qty)), 0));
const ban = (lines: Row[], quay = Q, them: object = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay, lines, payments: [{ method: 'TM', amount: tien(lines) }], ...them });
const ma = async (r: ReturnType<typeof ban>) => { const x = await r; return x.statusCode < 300 ? 'ok' : x.json().error?.details?.code; };
const xem = async (item: string, quay = Q, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/ban-hang/ton-hoa-don?quay=${quay}&ids=${item}`));
const so2 = async (item: string, quay = Q) => { const x = (await xem(item, quay)).items[0]; return x ? [x.invoiced, x.z] : null; };
const gui = async () => { await pump(T); await skipWait(T); await deliver(T); };
const keo = async () => { await pgq("UPDATE kiot_ton_hoa_don_lan SET hoi_luc = hoi_luc - interval '10 minutes' WHERE tenant_id = $1", [A]); return pull(T); };
const cong = (chi_nhanh: string, enabled: boolean, ten = 'ql') => k.goi(ten, 'PUT', '/kiot/cai-dat/ton-hoa-don', { chi_nhanh, enabled });
const nhanh = async (cn = 'CN1'): Promise<Row> => (await k.ok(k.goi('ql', 'GET', '/kiot/cai-dat/ton-hoa-don'))).branches.find((b: Row) => b.chi_nhanh === cn);
/** Mặt hàng mới: Kiot đếm `tong`, Kế toán có `tong` trong đó `z` không hoá đơn. */
const hang = async (tong: number, z: number) => { const sku = `T${++n}${k.RUN}`, id = await k.hang('ql', sku, KHO, String(tong)); so.nhap(sku, tong, z); return { id, sku }; };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiottz', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-gui'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] } });
  Q = `Q${k.RUN}`; Q2 = `R${k.RUN}`; KHO = `K${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1'); await k.quay(A, Q2, KHO, 'CN1');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop; pull = (await import('../src/ke-toan/keo-ve.js')).pullShop;
  fake = await new FakeKetoan().start(); so = new SoKhoGia(fake);
  await connect(T, fake.url, 'kt_ton_z_000000000000');
}, 180_000);
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('L4-TON-Z', () => {
  it('mặc định tắt: không hỏi Kế toán, không hiện, bán như trước; chỉ người sửa được cấu hình mới bật', async () => {
    const h = await hang(10, 6);
    await keo();
    expect([so.hoi, await xem(h.id)]).toEqual([0, { enabled: false, items: [] }]);
    expect(await ma(ban([dong(h.id, '6')]))).toBe('ok');
    expect((await cong('CN1', true, 'tn')).statusCode).toBe(403);
    expect((await cong('KHONG', true)).statusCode).toBe(404);
    await k.ok(cong('CN1', true));
    expect(await nhanh()).toMatchObject({ enabled: true, connected: true, fresh: false, asked_at: null });
  });

  it('tồn 10 có 6 không hoá đơn: hiện 4 (+6), bán 6 bị chặn và không ghi gì, bán 4 thì được; hết phần có hoá đơn thì không bán tiếp dù kho còn hàng', async () => {
    const h = await hang(10, 6);
    await keo();
    expect(await so2(h.id)).toEqual(['4', '6']);
    const x = await ban([dong(h.id, '6')]);
    expect([x.statusCode, x.json().error.details]).toMatchObject([409, { code: 'INVOICED_STOCK_SHORT', kho: KHO, items: [{ item_id: h.id, sku: h.sku, need: '6', available: '4', z: '6' }] }]);
    expect(x.json().error.message).toContain(`${h.sku} cần 6, tồn có hoá đơn 4 (còn 6 không hoá đơn`);
    expect((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2', [A, h.id]))[0]!.q).toBe(10);
    expect(await ma(ban([dong(h.id, '3'), dong(h.id, '2', '2')]))).toBe('INVOICED_STOCK_SHORT'); // hai dòng cùng mã cộng lại
    expect(await ma(ban([dong(h.id, '4')]))).toBe('ok');
    expect(await so2(h.id)).toEqual(['0', '6']);
    expect(await ma(ban([dong(h.id, '1')]))).toBe('INVOICED_STOCK_SHORT');
    const c = await hang(50, 20); await keo(); // số tròn chục không bị cắt số 0
    expect((await ban([dong(c.id, '40')])).json().error.details.items).toMatchObject([{ need: '40', available: '30', z: '20' }]);
  });

  it('không trừ hai lần: đơn chưa gửi, đã gửi, Kế toán đang giữ chờ duyệt, gửi mất trả lời; hỏi lại lúc nào cũng ra một số', async () => {
    const h = await hang(20, 5), con = async (v: string) => { expect(await so2(h.id)).toEqual([v, '5']); await keo(); expect([await so2(h.id), (await nhanh()).unsure]).toEqual([[v, '5'], 0]); expect(so.ton(h.sku).available).toBeGreaterThanOrEqual(Number(v)); };
    await keo();
    await ban([dong(h.id, '2')]); await pump(T); await con('13'); // trong hàng đợi, chưa gửi
    await gui(); expect(so.ton(h.sku).available).toBe(13); await con('13'); // Kế toán đã ghi
    fake.faults = ['cho-duyet']; await ban([dong(h.id, '3')]); await gui(); expect(so.ton(h.sku).available).toBe(13); await con('10');
    fake.faults = ['chet-sau']; await ban([dong(h.id, '4')]); await gui(); expect(so.ton(h.sku).available).toBe(9); await con('6'); // đã ghi mà Kiot chưa biết
    await gui(); await con('6');
  });

  it('Kế toán ghi đơn đúng lúc đang hỏi, hoặc đơn vừa bán chưa vào hàng đợi: không chắc thì giữ số cũ, số vẫn đúng', async () => {
    const h = await hang(20, 5);
    await keo();
    fake.faults = ['cho-duyet']; const s = await k.ok(ban([dong(h.id, '3')])); await gui();
    const cu = fake.stock!;
    fake.stock = (q) => { const r = cu(q); fake.docs.get(s.sale_id)!.status = 'posted'; return r; };
    await keo(); fake.stock = cu;
    expect([await so2(h.id), (await nhanh()).unsure]).toEqual([['12', '5'], 1]);
    await keo(); expect([await so2(h.id), (await nhanh()).unsure]).toEqual([['12', '5'], 0]);
    await ban([dong(h.id, '2')]); // sự kiện chưa phát
    await keo(); expect([await so2(h.id), (await nhanh()).unsure]).toEqual([['10', '5'], 1]);
    await gui();
  });

  it('quà bill Z lấy từ tồn tổng, dùng phần không hoá đơn trước; không còn phần đó thì ăn vào hàng có hoá đơn', async () => {
    const h = await hang(10, 2), mua = await hang(100, 0), n = await hang(10, 6);
    await keo();
    // quà bill Z trong cùng đơn không tính vào phần phải có hoá đơn
    expect((await ban([dong(n.id, '5'), quaZ(n.id, '1')])).json().error.details).toMatchObject({ code: 'INVOICED_STOCK_SHORT', items: [{ need: '5', available: '4', z: '6' }] });
    expect(await ma(ban([dong(n.id, '4'), quaZ(n.id, '1')]))).toBe('ok');
    expect(await so2(n.id)).toEqual(['0', '5']);
    expect(await ma(ban([dong(mua.id, '1'), quaZ(h.id, '1')]))).toBe('ok');
    expect(await so2(h.id)).toEqual(['8', '1']);
    await gui(); await keo(); expect(await so2(h.id)).toEqual(['8', '1']);
    expect(await ma(ban([dong(mua.id, '1'), quaZ(h.id, '3')]))).toBe('ok');
    expect(await so2(h.id)).toEqual(['6', '0']);
    await gui(); await keo(); expect(await so2(h.id)).toEqual(['6', '0']);
    expect(await ma(ban([dong(h.id, '6'), quaZ(h.id, '1')]))).toBe('STOCK_INSUFFICIENT'); // tồn tổng chỉ còn 6
    expect(await ma(ban([dong(h.id, '5'), quaZ(h.id, '1')]))).toBe('ok');
  });

  it('khách trả, đơn chờ chuyển khoản, huỷ đơn: phần có hoá đơn đổi đúng, trước và sau khi hỏi lại', async () => {
    const h = await hang(10, 4), ca = async (v: string) => { expect(await so2(h.id)).toEqual([v, '4']); await keo(); expect(await so2(h.id)).toEqual([v, '4']); };
    await keo();
    const s = await k.ok(ban([dong(h.id, '4')])); await gui(); await ca('2');
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, refund_method: 'TM', reason: 'Khách đổi ý', sale_no: s.sale_no, lines: [{ line_key: '1', qty: '3' }] })); await pump(T); await ca('5');
    await gui(); await ca('5');
    const cho = await k.ok(ban([dong(h.id, '2')], Q, { payments: [{ method: 'QR', amount: '200000' }], qr_wait: true })); await pump(T); await ca('3');
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, { reason: 'Khách bỏ' })); await pump(T); await ca('5');
  });

  it('đơn đã ghi sổ rồi huỷ ở quầy: Kế toán chưa huỷ xong thì giữ số cũ, không lấy nhầm số còn thiếu hàng của đơn đó', async () => {
    const h = await hang(10, 4), con = async (v: string, chuaRo: number) => { await keo(); expect([await so2(h.id), (await nhanh()).unsure]).toEqual([[v, '4'], chuaRo]); };
    await keo();
    const s = await k.ok(ban([dong(h.id, '2')], Q, { payments: [{ method: 'QR', amount: '200000' }], qr_wait: true })); await gui(); await con('4', 0);
    expect(so.ton(h.sku).total).toBe(8);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, { reason: 'Khách bỏ' }));
    await con('6', 1); // hàng đợi gửi chưa biết đơn đã huỷ
    await pump(T); await con('6', 1); // đã xếp việc báo huỷ, chưa báo
    await gui(); expect(so.ton(h.sku).total).toBe(10); await con('6', 0);
  });

  it('hai quầy bán cùng lúc phần có hoá đơn còn lại: tổng bán ra không quá, kể cả khi vòng hỏi Kế toán chạy xen vào', async () => {
    for (const lan of [1, 2, 3]) {
      const h = await hang(20, 13);
      await keo();
      expect((await Promise.all([ban([dong(h.id, '4')]), ban([dong(h.id, '4')], Q2)])).map((r) => r.statusCode).sort(), `lượt ${lan}`).toEqual([201, 409]);
      const r = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => (i === 3 ? keo().then(() => null) : ban([dong(h.id, '1')], i % 2 ? Q : Q2))));
      expect(r.filter((x) => x?.statusCode === 201).length).toBe(3);
      expect(await so2(h.id)).toEqual(['0', '13']);
      await gui();
    }
  }, 180_000);

  it('số quá 15 phút, Kế toán từ chối hoặc tắt máy, khoá thiếu quyền: không hiện, không chặn; nêu lý do ở cài đặt; có số lại thì chặn lại', async () => {
    const h = await hang(10, 6), het = () => pgq("UPDATE kiot_ton_hoa_don SET hoi_luc = hoi_luc - interval '16 minutes' WHERE tenant_id = $1", [A]);
    await keo(); fake.denied = '/api/v1/m/pos/stock';
    await keo();
    expect([await so2(h.id), (await nhanh()).fresh, (await nhanh()).issue]).toEqual([['4', '6'], false, 'Khoá thiếu quyền']);
    await het();
    expect(await xem(h.id)).toEqual({ enabled: true, items: [] });
    expect(await ma(ban([dong(h.id, '5')]))).toBe('ok');
    fake.denied = ''; await pump(T); await keo();
    expect([await so2(h.id), (await nhanh()).issue]).toEqual([['-1', '6'], '']);
    expect(await ma(ban([dong(h.id, '1')]))).toBe('INVOICED_STOCK_SHORT');
    await k.ok(cong('CN1', false)); expect([(await xem(h.id)).enabled, await ma(ban([dong(h.id, '1')]))]).toEqual([false, 'ok']);
    await k.ok(cong('CN1', true));
  });

  it('kho quà riêng: quà lên hoá đơn cũng chỉ lấy phần có hoá đơn của kho quà; Kế toán chưa khai kho quà thì không lấy nhầm số kho bán', async () => {
    const h = await hang(10, 0), KKM = `A${k.RUN}`, tang = (qty: string) => dong(h.id, qty, 'T', { is_gift: true, manual_reason: 'Khách quen' });
    await k.ok(k.goi('ql', 'POST', '/kiot/kho-qua', { chi_nhanh: 'CN1', kho: KKM }));
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KKM, lines: [{ item_id: h.id, counted: '5' }] }));
    await keo();
    expect((await pgq('SELECT loi FROM kiot_ton_hoa_don_lan WHERE tenant_id = $1 AND kho = $2', [A, KKM]))[0]!.loi).toBe('Kế toán chưa khai kho quà của chi nhánh này');
    expect(await ma(ban([dong(h.id, '1'), tang('1')]))).toBe('ok');
    await gui(); so.khoQua = KKM; so.nhap(h.sku, 5, 3, KKM); await keo();
    expect(await ma(ban([dong(h.id, '1'), tang('2')]))).toBe('INVOICED_STOCK_SHORT');
    expect(await ma(ban([dong(h.id, '1'), tang('1')]))).toBe('ok');
    expect(await so2(h.id)).toEqual(['8', '0']);
    await gui();
  });

  it('chi nhánh bán từ hai kho: không đoán kho của Kế toán, nêu lý do và vẫn bán', async () => {
    const q3 = `S${k.RUN}`, k3 = `L${k.RUN}`;
    await k.quay(A, q3, k3, 'CN3'); await k.quay(A, `U${k.RUN}`, `M${k.RUN}`, 'CN3'); await k.ok(cong('CN3', true));
    await keo();
    expect((await nhanh('CN3')).issue).toContain('đúng một kho riêng');
  });
});
