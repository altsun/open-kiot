// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:20 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — phát hành hoá đơn của đơn bán: một đơn đúng một hoá đơn dù mất trả lời, chết giữa chừng, bấm hai lần. Nhà cung cấp là GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InvoiceProvider } from '../src/hoa-don/nha-cung-cap.js';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_430_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let Q = '', AO = '', QUA = '';
type Row = Record<string, any>;
const LE = { name: '' }, CTY = { tax_code: '0101243150', name: 'Công ty Mẫu', address: '1 phố Mẫu', email: '' };
const dong = (item: string, key: string, them: object = {}) => ({ line_key: key, item_id: item, qty: '1', ...them });
const ban = (lines: object[] = [dong(AO, '1')], ten = 'tn') => k.ok(k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: '100000' }] })) as Promise<Row>;
const goi = (id: string, buyer: object = LE, skip: string[] = [], ten = 'tn') => k.goi(ten, 'POST', `/kiot/hoa-don/don/${id}/phat-hanh`, { buyer, skip });
const lap = (id: string, buyer: object = LE, skip: string[] = []): Promise<Row> => k.ok(goi(id, buyer, skip));
const lai = (id: string) => k.goi('tn', 'POST', `/kiot/hoa-don/don/${id}/gui-lai`, {});
const xem = (id: string): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${id}`));
const loi = async (r: ReturnType<typeof goi>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code, x.json().error?.details?.field].filter(Boolean); };
const noi = (issuer: string) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer, reason: 'thử hoá đơn' }));
const denHan = () => pgq('UPDATE kiot_einvoice SET next_at = now() WHERE tenant_id = $1', [A]);
const soCua = async (id: string) => (await pgq('SELECT g.n FROM kiot_einvoice_gia_lap g JOIN kiot_einvoice e ON e.txn_id = g.txn_id JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [id])).length;
/** Nhà cung cấp giả lập, đếm lần gọi và cho hỏng theo ý. */
function ncc(hong: Partial<InvoiceProvider> = {}) {
  const goc = NCC.simulatedProvider(String(A)), dem = { find: 0, issue: 0, sendTax: 0 };
  const p: InvoiceProvider = { name: goc.name, simulated: true,
    find: (x) => { dem.find++; return (hong.find ?? goc.find)(x); }, issue: (x) => { dem.issue++; return (hong.issue ?? goc.issue)(x); }, sendTax: (x) => { dem.sendTax++; return (hong.sendTax ?? goc.sendTax)(x); } };
  return { dem, goc, chay: () => HD.issueDue(String(A), () => p) };
}

beforeAll(async () => {
  k = await khung('kiothd', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  Q = `HD${k.RUN}`;
  await k.quay(A, Q, `KH${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '1000');
  QUA = await k.hang('ql', `QUA${k.RUN}`, `KH${k.RUN}`, '1000');
  const id = (await pgq('SELECT id::text FROM kiot_hang_ban WHERE tenant_id = $1 AND item_id = $2', [A, QUA]))[0]!.id;
  await k.ok(k.goi('ql', 'PATCH' as 'PUT', `/kiot/hang-ban/${id}`, { gui_thue: false }));
});
afterAll(() => k?.dong());

describe('P5-HDDT-MC phát hành', () => {
  it('cửa hàng chưa bật thì không phát hành; bật rồi thì bấm xong trả về ngay, chạy ngầm ra số và gửi thuế', async () => {
    const s = await ban();
    expect(await loi(goi(s.sale_id))).toEqual([409, 'EINVOICE_OFF']);
    expect(await xem(s.sale_id)).toMatchObject({ issuer: 'none', state: 'none', can_issue: false });
    await noi('kiot');
    expect(await xem(s.sale_id)).toMatchObject({ issuer: 'kiot', can_issue: true, simulated: true, lines: [{ send: true, lock: 'paid', unit_price: '92592.59', net: '92593', tax: '7407', gross: '100000' }] });
    expect(await lap(s.sale_id)).toMatchObject({ state: 'queued', can_issue: false, can_retry: false, totals: { net: '92593', tax: '7407', gross: '100000' }, buyer: { name: 'Bán cho người tiêu dùng' } });
    expect(await loi(goi(s.sale_id))).toEqual([409, 'EINVOICE_BUSY']);
    const p = ncc(); await p.chay();
    const x = await xem(s.sale_id);
    expect([x.state, x.invoice_no, x.invoice_date, p.dem]).toEqual(['done', expect.stringMatching(/^GIALAP\d{7}$/), day(0), { find: 0, issue: 1, sendTax: 1 }]);
    expect(await loi(goi(s.sale_id))).toEqual([409, 'EINVOICE_ISSUED']);
    expect(await loi(lai(s.sale_id))).toEqual([409, 'NOTHING_TO_RETRY']);
    const log = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}/nhat-ky`));
    expect(log.items.map((l: Row) => [l.step, l.outcome])).toEqual([['cqt', 'tax_accepted'], ['issue', 'issued'], ['request', 'queued']]);
  });

  it('hai người cùng bấm: một người được, một người báo đang phát hành; hai tiến trình cùng chạy vẫn một lần phát hành', async () => {
    await noi('kiot');
    const s = await ban(), r = await Promise.all([goi(s.sale_id), goi(s.sale_id, LE, [], 'ql')]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    const p = ncc(); await Promise.all([p.chay(), p.chay()]);
    expect([p.dem.issue, (await xem(s.sale_id)).state, await soCua(s.sale_id)]).toEqual([1, 'done', 1]);
  });
});

describe('P5-HDDT-MC chưa rõ kết quả', () => {
  beforeEach(() => noi('kiot'));
  it('đã phát hành mà mất trả lời: lần sau tra ra số cũ, không phát hành lần hai', async () => {
    const s = await ban(); await lap(s.sale_id);
    const p = ncc({ issue: async (r) => { await p.goc.issue(r); throw new Error('socket hang up'); } });
    await p.chay();
    expect(await xem(s.sale_id)).toMatchObject({ state: 'queued', code: 'UNAVAILABLE', invoice_no: '' });
    expect(await p.chay()).toBe(0); // chưa đến hạn thử lại
    await denHan(); await p.chay();
    expect([p.dem, (await xem(s.sale_id)).state, await soCua(s.sale_id)]).toEqual([{ find: 1, issue: 1, sendTax: 1 }, 'done', 1]);
  });

  it('tiến trình chết ngay sau khi gọi: việc được nhận lại sau hạn giữ và cũng tra trước', async () => {
    const s = await ban(); await lap(s.sale_id);
    const p = ncc({ issue: async (r) => { await p.goc.issue(r); return new Promise(() => {}); } });
    void p.chay();
    for (let i = 0; i < 50 && !(await soCua(s.sale_id)); i++) await new Promise((r) => setTimeout(r, 50));
    const q = ncc(); expect(await q.chay()).toBe(0);
    await pgq(`UPDATE kiot_einvoice SET lease_until = now() - interval '1 second' WHERE tenant_id = $1 AND lease_until IS NOT NULL`, [A]);
    await q.chay();
    expect([q.dem.find, q.dem.issue, (await xem(s.sale_id)).state]).toEqual([1, 0, 'done']);
  });

  it('nhà cung cấp tắt mãi: dừng sau 6 lần, không cho sửa nội dung; gửi lại thì tra trước rồi mới phát hành', async () => {
    const s = await ban(); await lap(s.sale_id, CTY);
    const tat = async () => { throw new Error('ECONNREFUSED'); }, p = ncc({ find: tat, issue: tat });
    for (let i = 0; i < 6; i++) { await denHan(); await p.chay(); }
    expect([p.dem.issue, p.dem.find]).toEqual([1, 5]); // chưa tra được thì chưa phát hành thêm
    expect(await xem(s.sale_id)).toMatchObject({ state: 'issue_error', code: 'UNAVAILABLE', can_issue: false, can_retry: true });
    expect(await loi(goi(s.sale_id))).toEqual([409, 'EINVOICE_UNCERTAIN']);
    await k.ok(lai(s.sale_id));
    const q = ncc(); await q.chay();
    expect([q.dem, (await xem(s.sale_id)).buyer.name]).toEqual([{ find: 1, issue: 1, sendTax: 1 }, 'Công ty Mẫu']);
  });

  it('có số mà cơ quan thuế từ chối: giữ số, gửi lại chỉ gửi thuế', async () => {
    const s = await ban(); await lap(s.sale_id);
    const p = ncc({ sendTax: async () => { throw new NCC.InvoiceRejected('CQT_01', 'Cơ quan thuế từ chối'); } });
    await p.chay();
    const x = await xem(s.sale_id);
    expect([x.state, x.code, x.can_issue, x.can_retry, x.invoice_no !== '']).toEqual(['cqt_error', 'CQT_01', false, true, true]);
    await k.ok(lai(s.sale_id));
    const q = ncc(); await q.chay();
    expect([q.dem, (await xem(s.sale_id)).invoice_no]).toEqual([{ find: 0, issue: 0, sendTax: 1 }, x.invoice_no]);
  });
});

describe('P5-HDDT-MC người mua, dòng, nơi phát hành', () => {
  it('nhà cung cấp từ chối người mua: sửa rồi phát hành lại bằng cùng mã giao dịch', async () => {
    await noi('kiot');
    const s = await ban(), ma = async () => (await pgq('SELECT e.txn_id::text AS t FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [s.sale_id]))[0]!.t;
    expect(await loi(goi(s.sale_id, { ...CTY, address: '' }))).toEqual([400, 'BUYER_INVALID', 'address']);
    await lap(s.sale_id, { ...CTY, tax_code: '0000000000' }); await ncc().chay();
    const t = await ma();
    expect(await xem(s.sale_id)).toMatchObject({ state: 'issue_error', code: 'BUYER_TAX_CODE', can_issue: true, buyer: { address: '1 phố Mẫu' } });
    await lap(s.sale_id, CTY); await ncc().chay();
    expect([(await xem(s.sale_id)).state, await ma()]).toEqual(['done', t]);
  });

  it('dòng có tiền không bỏ được; quà 0đ thì bỏ được và được nhớ; đơn không còn dòng phải khai thì không gửi', async () => {
    await noi('kiot');
    const s = await ban([dong(AO, '1'), dong(AO, '2', { is_gift: true, manual_reason: 'Khách quen' })], 'ql');
    expect(await loi(goi(s.sale_id, LE, ['1']))).toEqual([400, 'LINE_MUST_SEND']);
    expect(await loi(goi(s.sale_id, LE, ['9']))).toEqual([400, 'LINE_UNKNOWN']);
    expect((await xem(s.sale_id)).lines.map((l: Row) => [l.send, l.lock])).toEqual([[true, 'paid'], [true, null]]);
    expect((await lap(s.sale_id, LE, ['2'])).lines.map((l: Row) => l.send)).toEqual([true, false]);
    const z = await ban([dong(QUA, '1')]), p = ncc();
    expect(await lap(z.sale_id)).toMatchObject({ state: 'skipped', all_z: true, totals: { gross: '0' } });
    await p.chay();
    expect(p.dem.issue).toBe(1); // chỉ đơn đầu
  });

  it('Kế toán phát hành: chỉ lưu người mua; việc đang chờ mà đổi sang Kế toán thì dừng, trừ khi đã lỡ phát hành', async () => {
    await noi('kiot');
    const cho = await ban(), lo = await ban();
    await lap(lo.sale_id);
    const p = ncc({ issue: async (r) => { await p.goc.issue(r); throw new Error('timeout'); } }); await p.chay();
    await lap(cho.sale_id); await noi('accounting');
    const s = await ban();
    expect(await lap(s.sale_id, CTY)).toMatchObject({ state: 'accounting', issuer: 'accounting', buyer: { tax_code: CTY.tax_code } });
    await denHan(); const q = ncc(); await q.chay();
    expect([q.dem.issue, (await xem(cho.sale_id)).state, (await xem(lo.sale_id)).state, await soCua(s.sale_id)]).toEqual([0, 'accounting', 'done', 0]);
  });

  // [2026-12-27 10:27 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CT
  it('hộp hoá đơn kèm phiếu bán: giờ, khách, thu ngân, thanh toán; danh sách kèm mã bill Z của đơn có hàng không gửi thuế', async () => {
    await noi('kiot');
    const z = await ban([dong(AO, '1'), dong(QUA, '2', { is_gift: true, manual_reason: 'tặng' })], 'ql'), thuong = await ban();
    expect((await xem(z.sale_id)).doc).toEqual({ created_at: expect.stringMatching(/^\d{4}-.*Z$/), customer: '', phone: '', cashier: 'ql', total: '100000', debt: '0', payments: [{ method: 'TM', amount: '100000' }] });
    const { items } = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}`)), dongCua = (s: Row) => { const x = items.find((r: Row) => r.sale_id === s.sale_id); return [x.has_z, x.z_code, x.all_z]; };
    expect([dongCua(z), dongCua(thuong)]).toEqual([[true, `${z.sale_no}Z`, false], [false, '', false]]);
    // [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT
    const tim = async (q: string) => (await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}&q=${q}`))).items.map((r: Row) => r.sale_no);
    expect([await tim(`${z.sale_no}Z`), await tim(`${z.sale_no}z`), await tim(`${thuong.sale_no}Z`)]).toEqual([[z.sale_no], [z.sale_no], []]);
  });
  it('quầy còn chạy hệ thống cũ thì Kiot không phát hành; bản chạy thật không dùng nhà cung cấp giả lập', async () => {
    await noi('kiot');
    const s = await ban();
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from: 'native', to: 'legacy', quay: Q, reason: 'thử hoá đơn' }));
    expect(await loi(goi(s.sale_id))).toEqual([409, 'CUTOVER_NO_POST']);
    const cu = process.env.NODE_ENV;
    try { process.env.NODE_ENV = 'production'; expect(NCC.defaultProvider(String(A))).toBeNull(); } finally { process.env.NODE_ENV = cu; }
    expect(NCC.defaultProvider(String(A))?.simulated).toBe(true);
  });

  it('danh sách theo ngày: đủ đơn chưa gửi, đếm theo nhóm, lọc; người chi nhánh khác và cửa hàng khác không thấy', async () => {
    const ds = (ten: string, q = '') => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}${q}`)) as Promise<Row>;
    const r = await ds('tn'), n = (await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n;
    expect([r.items.length, Object.values(r.counts as Record<string, number>).reduce((a, b) => a + b, 0)]).toEqual([n, n]);
    for (const g of ['sent', 'pending', 'failed', 'skipped']) expect((await ds('tn', `&group=${g}`)).items.length).toBe(r.counts[g]);
    expect([r.counts.skipped, r.counts.sent > 3]).toEqual([1, true]);
    const x = r.items.find((i: Row) => i.state === 'done');
    expect((await ds('tn', `&q=${x.invoice_no}`)).items.map((i: Row) => i.sale_id)).toEqual([x.sale_id]);
    expect([(await ds('tn2')).items, (await ds('khac')).items]).toEqual([[], []]);
    expect([(await k.goi('tn2', 'GET', `/kiot/hoa-don/don/${x.sale_id}`)).statusCode, (await k.goi('khac', 'GET', `/kiot/hoa-don/don/${x.sale_id}`)).statusCode]).toEqual([403, 404]);
  });
});
