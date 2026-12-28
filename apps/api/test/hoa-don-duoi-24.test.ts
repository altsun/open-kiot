// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:50 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — hàng dưới 24 tháng: khai mã, quà nào không lên hoá đơn, hỏi lần hai, cột nhóm tuổi. API và PostgreSQL thử là thật, nhà cung cấp là GIẢ LẬP.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_470_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', SUA = '', AO = '', QUA = '', sSUA = '', sAO = '', sQUA = '';
type Row = Record<string, any>;
const KHAI = '/kiot/cai-dat/hang-duoi-24';
const khai = (add: string[], remove: string[] = [], ten = 'ql') => k.goi(ten, 'PUT', KHAI, { add, remove });
const dong = (item: string, key: string, them: object = {}) => ({ line_key: key, item_id: item, qty: '1', ...them });
const ban = async (lines: object[], tong: string, promo?: object): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: tong }], ...(promo ? { promo } : {}) }));
const xem = (id: string): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${id}`));
const gui = (id: string, them: object = {}) => k.goi('tn', 'POST', `/kiot/hoa-don/don/${id}/phat-hanh`, { buyer: {}, ...them });
const noi = (issuer: string) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer, reason: 'thử hoá đơn' }));
const khoa = (x: Row) => x.lines.map((l: Row) => [l.sku, l.send, l.lock, l.under24]);
const loi = async (r: ReturnType<typeof gui>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code, x.json().error?.details?.skus]; };
/** Mua hàng này thì tặng một món quà. */
async function banKemQua(mua: string, them: object[] = [], tong = '100000'): Promise<Row> {
  const p = await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `T${mua.slice(-6)}`.toUpperCase().replace(/[^A-Z0-9]/g, 'X'), name: 'Mua tặng', kind: 'buy_get', active: true, allow_stack: false, rules: [{ type: 'buy_get', buy: [{ item_id: mua, qty: '1' }], gifts: [{ item_id: QUA, qty: 1 }] }] }));
  const lines = [dong(mua, '1'), ...them], g = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo: {} }));
  const s = await ban(lines, tong, { selected: [g.promo.rows[0].key] });
  await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${p.id}/luu-tru`, {}));
  return s;
}

beforeAll(async () => {
  k = await khung('kiot24', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `TR${k.RUN}`; sSUA = `SUA${k.RUN}`; sAO = `AO${k.RUN}`; sQUA = `QUA${k.RUN}`;
  await k.quay(A, Q, `KT${k.RUN}`, 'CN1');
  [SUA, AO, QUA] = [await k.hang('ql', sSUA, `KT${k.RUN}`, '1000'), await k.hang('ql', sAO, `KT${k.RUN}`, '1000'), await k.hang('ql', sQUA, `KT${k.RUN}`, '1000')];
  await noi('kiot');
});
afterEach(async () => { await pgq('DELETE FROM kiot_hang_duoi_24 WHERE tenant_id = $1', [A]); await noi('kiot'); });
afterAll(() => k?.dong());

describe('P5-HDDT-24 khai mã', () => {
  it('thêm nhiều mã một lần, thêm lại không trùng, tìm theo mã hoặc tên, bỏ được; cửa hàng khác không thấy', async () => {
    expect(await k.ok(khai([sSUA, sAO, sSUA]))).toEqual({ added: 2, removed: 0 });
    expect(await k.ok(khai([sSUA]))).toEqual({ added: 0, removed: 0 });
    expect(await k.ok(k.goi('ql', 'GET', `${KHAI}?q=sua`))).toMatchObject({ items: [{ sku: sSUA }], total: 1 });
    expect((await k.ok(k.goi('ql', 'GET', `${KHAI}?q=%25`))).total).toBe(0); // dấu % là chữ, không phải ký tự đại diện
    expect((await k.ok(k.goi('khac', 'GET', KHAI))).total).toBe(0);
    expect(await k.ok(khai([], [sSUA]))).toEqual({ added: 0, removed: 1 });
    expect(await k.ok(k.goi('ql', 'GET', KHAI))).toMatchObject({ total: 1, items: [{ sku: sAO }] });
  });
  it('có một mã lạ thì không ghi mã nào và nói rõ mã đó; thu ngân không sửa được', async () => {
    expect(await loi(khai([sSUA, 'KHONG-CO']))).toEqual([400, 'SKU_UNKNOWN', ['KHONG-CO']]);
    expect((await k.ok(k.goi('ql', 'GET', KHAI))).total).toBe(0);
    expect((await khai([sSUA], [], 'tn')).statusCode).toBe(403);
  });
});

describe('P5-HDDT-24 hoá đơn', () => {
  it('quà của hàng dưới 24 tháng bị bỏ và khoá; quà của hàng thường trong cùng đơn vẫn bật tắt được', async () => {
    await k.ok(khai([sSUA]));
    expect(khoa(await xem((await banKemQua(SUA)).sale_id))).toEqual([[sSUA, true, 'paid', true], [sQUA, false, 'z', false]]); // L2-Z24: đã sang bill Z lúc chốt
    expect(khoa(await xem((await banKemQua(AO, [dong(SUA, '2')], '200000')).sale_id))).toEqual([[sAO, true, 'paid', false], [sSUA, true, 'paid', true], [sQUA, true, null, false]]);
  });
  it('quà không gắn mặt hàng nào: bỏ và khoá khi đơn có hàng dưới 24 tháng; mã quà nằm trong danh sách mà hàng bán thì không thì vẫn bật tắt được', async () => {
    await k.ok(khai([sSUA]));
    const tay = dong(QUA, '2', { is_gift: true, manual_reason: 'Khách quen' });
    expect(khoa(await xem((await ban([dong(SUA, '1'), tay], '100000')).sale_id))[1]).toEqual([sQUA, false, 'under24_order', false]);
    await k.ok(khai([sQUA], [sSUA]));
    expect(khoa(await xem((await ban([dong(SUA, '1'), tay], '100000')).sale_id))).toEqual([[sSUA, true, 'paid', false], [sQUA, true, null, false]]);
  });
  it('đơn chốt trước khi khai mã: quà chưa sang bill Z, vẫn bị bỏ và khoá trên hộp gửi thuế', async () => {
    const s = await banKemQua(SUA);
    await k.ok(khai([sSUA]));
    expect(khoa(await xem(s.sale_id))).toEqual([[sSUA, true, 'paid', true], [sQUA, false, 'under24', false]]);
  });
  // L3-QUA-CHUA-RO: xoá hoặc sửa dấu vết chương trình thẳng ở CSDL để dựng đơn thiếu dữ liệu
  it('quà không rõ hàng chính: không tự bỏ dù đơn có hàng dưới 24 tháng, báo rõ dòng nào, người lập bỏ được; quà rõ nguồn thì không báo; gửi rồi thì thôi báo', async () => {
    const quen = async (sua: string) => { const s = await banKemQua(SUA); await pgq(`${sua} WHERE k.sale_id = (SELECT id FROM kiot_sale WHERE doc_ref = $1)`, [s.sale_id], true); return s; };
    const mat = await quen('DELETE FROM kiot_sale_khuyen_mai k'), lech = await quen("UPDATE kiot_sale_khuyen_mai k SET main_items = '{999999999}'"), ro = await banKemQua(SUA), tay = await ban([dong(SUA, '1'), dong(QUA, '2', { is_gift: true, manual_reason: 'Khách quen' })], '100000');
    await k.ok(khai([sSUA]));
    const bao = async (s: Row) => (await xem(s.sale_id)).lines.map((l: Row) => [l.sku, l.send, l.lock, l.parent_unknown]);
    for (const s of [mat, lech]) expect(await bao(s)).toEqual([[sSUA, true, 'paid', false], [sQUA, true, null, true]]);
    expect([(await bao(ro))[1], (await bao(tay))[1]]).toEqual([[sQUA, false, 'under24', false], [sQUA, false, 'under24_order', false]]);
    const key = (await xem(mat.sale_id)).lines[1].line_key;
    expect(await k.ok(gui(mat.sale_id, { skip: [key], confirm_under24: true }))).toMatchObject({ state: 'queued' });
    expect((await bao(mat))[1]).toEqual([sQUA, false, null, false]);
  });
  it('gửi thuế lần đầu bị hỏi lại kèm mã hàng, chưa ghi gì; xác nhận rồi mới vào hàng chờ và quà không có trên hoá đơn', async () => {
    await k.ok(khai([sSUA]));
    const s = await banKemQua(SUA);
    expect(await loi(gui(s.sale_id))).toEqual([409, 'UNDER24_CONFIRM', [sSUA]]);
    expect((await xem(s.sale_id)).state).toBe('none');
    expect(await k.ok(gui(s.sale_id, { confirm_under24: true }))).toMatchObject({ state: 'queued', totals: { gross: '100000' } });
    const { rows } = { rows: await pgq('SELECT e.lines FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [s.sale_id]) };
    expect(rows[0]!.lines.map((l: Row) => l.name)).toHaveLength(1);
  });
  it('đã gửi rồi mới khai mã: hộp vẫn hiện đúng dòng đã gửi', async () => {
    const s = await banKemQua(SUA);
    await k.ok(gui(s.sale_id));
    await k.ok(khai([sSUA]));
    expect(khoa(await xem(s.sale_id)).map((l: unknown[]) => l[1])).toEqual([true, true]);
  });
  it('Kế toán phát hành thì Kiot chỉ lưu người mua, không hỏi lần hai', async () => {
    await k.ok(khai([sSUA])); await noi('accounting');
    expect(await k.ok(gui((await ban([dong(SUA, '1')], '100000')).sale_id))).toMatchObject({ state: 'accounting' });
  });
  it('danh sách gửi thuế báo nhóm tuổi theo hàng bán, không theo quà', async () => {
    const co = await ban([dong(SUA, '1')], '100000'), khong = await ban([dong(AO, '1'), dong(SUA, '2', { is_gift: true, manual_reason: 'Khách quen' })], '100000');
    await k.ok(khai([sSUA]));
    const { items } = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}`));
    const tuoi = (id: string) => items.find((x: Row) => x.sale_id === id).under24;
    expect([tuoi(co.sale_id), tuoi(khong.sale_id)]).toEqual([true, false]);
  });
  it('danh sách lọc theo ngày, nhóm trạng thái, nhóm tuổi và loại chứng từ; số đếm theo đúng bộ lọc', async () => {
    const co = await ban([dong(SUA, '1')], '100000'), khong = await ban([dong(AO, '1')], '100000');
    await k.ok(khai([sSUA]));
    const HD = await import('../src/hoa-don/gui.js'), NCC = await import('../src/hoa-don/nha-cung-cap.js');
    await k.ok(gui(co.sale_id, { confirm_under24: true })); await HD.issueDue(String(A), () => NCC.simulatedProvider(String(A)));
    const tra = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: co.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'đổi ý', refund_method: 'TM' }));
    const ds = async (loc: string, from = day(0), to = from) => { const r = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${from}&to=${to}${loc}`)); expect((Object.values(r.counts) as number[]).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(r.items.length); return r.items.map((x: Row) => x.return_no || x.sale_id) as string[]; };
    const trong = (xs: string[]) => [co.sale_id, khong.sale_id, tra.return_no].map((x) => xs.includes(x));
    expect(trong(await ds(''))).toEqual([true, true, true]);
    expect(trong(await ds('&age=under24'))).toEqual([true, false, false]);
    expect(trong(await ds('&age=over24'))).toEqual([false, true, false]);
    expect(trong(await ds('&kind=sale'))).toEqual([true, true, false]);
    expect(await ds('&kind=adjustment')).toEqual([tra.return_no]);
    expect(trong(await ds('&group=sent'))).toEqual([true, false, false]);
    expect(trong(await ds('&group=pending&kind=sale'))).toEqual([false, true, false]);
    expect(await ds('', '2020-01-01', '2020-01-02')).toEqual([]);
    const r = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}&kind=adjustment`));
    expect(r.counts).toEqual({ sent: 0, pending: 1, failed: 0, skipped: 0 });
  });
});
