// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:00 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — khoá sổ theo chi nhánh: ngay trước, đúng, ngay sau mốc theo giờ Việt Nam; thu nợ, sửa hình thức, hoá đơn. API và PostgreSQL thử là thật, nhà cung cấp hoá đơn là GIẢ LẬP.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { InvoiceProvider } from '../src/hoa-don/nha-cung-cap.js';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_490_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let Q = '', Q2 = '', AO = '';
const KH = '0900000145';
type Row = Record<string, any>;
const MOC = '/kiot/cai-dat/khoa-so';
/** Giờ Việt Nam tới giây, lệch `giay` giây so với lúc đó. */
const vn = (at: Date, giay = 0) => new Date(at.getTime() + 7 * 3600_000 + giay * 1000).toISOString().slice(0, 19);
const dat = (at: string, branch = 'CN1', ten = 'ql', reason = 'chốt số liệu') => k.goi(ten, 'PUT', MOC, { branch, at, reason });
const lucLap = async (s: Row): Promise<Date> => (await pgq('SELECT created_at FROM kiot_sale WHERE doc_ref = $1', [s.sale_id]))[0]!.created_at as Date;
const ban = (them: Row = {}, quay = Q): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }], ...them }));
const banNo = () => ban({ payments: [], debt: '100000', partner_name: 'Khách Mẫu', partner_phone: KH });
const thu = (s: Row, idem?: string) => k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: KH, sale_id: s.sale_id, payments: [{ method: 'TM', amount: '10000' }] }, idem);
const goc = async (s: Row): Promise<string> => (await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`))).payments[0].origin_id;
const sua = (origin_id: string, method = 'CK', amount = '100000') => k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id, lines: [{ method, amount }] });
const HOA = (s: Row) => `/kiot/hoa-don/don/${s.sale_id}`;
const gui = (s: Row) => k.goi('ql', 'POST', `${HOA(s)}/phat-hanh`, { buyer: {} });
const xem = (s: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', HOA(s)));
const loi = async (r: ReturnType<typeof dat>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code].filter(Boolean); };
const KHOA = [409, 'BOOK_CLOSED'], nghi = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const chay = (hong: Partial<InvoiceProvider> = {}) => HD.issueDue(String(A), () => ({ ...NCC.simulatedProvider(String(A)), ...hong }));
/** Đặt mốc đúng giây lập đơn. */
const khoa = async (s: Row) => k.ok(dat(vn(await lucLap(s))));

beforeAll(async () => {
  k = await khung('kiotkso', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:hoa-don-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  Q = `KS${k.RUN}`; Q2 = `KT${k.RUN}`;
  await k.quay(A, Q, `KK${k.RUN}`, 'CN1'); await k.quay(A, Q2, `KK${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, `KK${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử khoá sổ' }));
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử khoá sổ' }));
});
afterEach(async () => { await pgq('DELETE FROM kiot_khoa_so WHERE tenant_id = $1', [A]); });
afterAll(() => k?.dong());

describe('P5-KSO mốc khoá sổ', () => {
  it('đơn lập ngay trước và đúng giây của mốc thì khoá, ngay sau mốc thì mở; chưa đặt hoặc đã bỏ mốc thì như cũ', async () => {
    const s = await banNo(), luc = await lucLap(s);
    expect(await loi(thu(s))).toEqual([200]); // chưa đặt mốc
    await k.ok(dat(vn(luc, -1)));
    expect(await loi(thu(s))).toEqual([200]); // đơn sau mốc một giây
    await k.ok(dat(vn(luc)));
    expect(await loi(thu(s))).toEqual(KHOA); // đúng giây, dù đơn lập vào nửa sau của giây đó
    await nghi(1_100);
    await k.ok(dat(vn(luc, 1)));
    const r = await thu(s);
    expect(r.json().error).toMatchObject({ details: { code: 'BOOK_CLOSED' }, message: expect.stringContaining(s.sale_no) });
    expect(await k.ok(dat(''))).toMatchObject({ at: '', label: '' });
    expect(await loi(thu(s))).toEqual([200]);
  });
  it('mốc theo giờ Việt Nam, riêng từng chi nhánh, ghi ai đặt và vì sao; không nhận mốc tương lai, ngày không có thật, thiếu lý do hay người không có quyền', async () => {
    const s = await ban({}, Q2), at = vn(new Date());
    expect(await k.ok(dat(at))).toMatchObject({ branch: 'CN1', at, label: `${at.slice(11)} ${at.slice(8, 10)}/${at.slice(5, 7)}/${at.slice(0, 4)}`, reason: 'chốt số liệu', by: 'ql' });
    expect((await pgq('SELECT closed_at FROM kiot_khoa_so WHERE tenant_id = $1', [A]))[0]!.closed_at).toEqual(new Date(`${at}+07:00`));
    expect((await sua(await goc(s))).statusCode).toBe(200); // chi nhánh khác không bị khoá theo
    expect(await loi(dat(vn(new Date(), 60)))).toEqual([400, 'TIME_FUTURE']);
    expect(await loi(dat('2026-02-30T10:00'))).toEqual([400, 'TIME_INVALID']);
    expect((await dat(at, 'CN1', 'ql', ' ')).statusCode).toBe(400);
    expect((await dat(at, 'CN2', 'tn')).statusCode).toBe(403);
    expect((await dat(at, 'CN9')).statusCode).toBe(404);
  });
});

describe('P5-KSO tiền', () => {
  it('không sửa được hình thức của đơn đã khoá, kể cả khoản thu nợ của đơn đó thu sau này; đơn sau mốc vẫn sửa được', async () => {
    const s = await ban(), no = await banNo(), phieu = (await k.ok(thu(no))).receipts[0].receipt_id;
    const cid = (await pgq('SELECT collection_id FROM kiot_debt_receipt WHERE doc_ref = $1', [phieu]))[0]!.collection_id as string;
    await khoa(no); await nghi(1_100);
    const moi = await ban();
    expect(await loi(sua(await goc(s)))).toEqual(KHOA);
    expect(await loi(sua(cid, 'CK', '10000'))).toEqual(KHOA);
    expect(await loi(sua(await goc(moi)))).toEqual([200]);
  });
  it('thu nợ không chỉ đơn mà tiền rơi vào đơn đã khoá thì dừng, không ghi phiếu nào', async () => {
    const s = await banNo(); await khoa(s);
    const dem = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_debt_receipt WHERE tenant_id = $1', [A]))[0]!.n, truoc = await dem();
    expect(await loi(k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: KH, payments: [{ method: 'TM', amount: '10000' }] }))).toEqual(KHOA);
    expect(await dem()).toBe(truoc);
  });
  it('không sửa được ghi chú của đơn đã khoá, ghi chú cũ giữ nguyên; đơn sau mốc và lúc bỏ mốc thì sửa được', async () => {
    const s = await ban(), ghi = (x: Row, note: string) => k.goi('ql', 'PUT', `/kiot/ban-hang/${x.sale_id}/ghi-chu`, { note }), doc = async (x: Row) => (await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${x.sale_id}`))).note;
    await k.ok(ghi(s, 'giao buổi sáng')); await khoa(s); await nghi(1_100);
    const sau = await ban();
    expect(await loi(ghi(s, 'đổi sau khi khoá'))).toEqual(KHOA);
    expect([await doc(s), (await ghi(sau, 'đơn mới')).statusCode]).toEqual(['giao buổi sáng', 200]);
    await k.ok(dat('')); await k.ok(ghi(s, 'đã mở lại'));
    expect(await doc(s)).toBe('đã mở lại');
  });
  it('gửi lại cùng khoá chống trùng sau khi khoá sổ: trả đúng kết quả cũ, không báo lỗi và không ghi thêm', async () => {
    const s = await banNo(), h = `kso-${k.RUN}`, a = await k.ok(thu(s, h));
    await khoa(s);
    expect(await k.ok(thu(s, h))).toEqual(a);
    expect(await loi(thu(s))).toEqual(KHOA);
  });
  it('đang thu dở mà có người đặt mốc: lệnh đặt mốc chờ việc thu xong, đặt xong thì không còn việc nào lọt', async () => {
    const s = await banNo(), at = vn(await lucLap(s));
    const r = await Promise.all([...Array.from({ length: 6 }, () => thu(s)), dat(at), ...Array.from({ length: 3 }, () => thu(s))].map((x) => x.then((y) => y)));
    const lap = (await pgq('SELECT max(r.created_at) AS cuoi, count(*)::int AS n FROM kiot_debt_receipt r JOIN kiot_debt_allocation a ON a.receipt_id = r.id JOIN kiot_sale s ON s.id = a.sale_id WHERE s.doc_ref = $1', [s.sale_id]))[0]!;
    expect(r[6]!.statusCode).toBe(200);
    expect(lap.n).toBe(r.filter((x, i) => i !== 6 && x.statusCode === 200).length);
    expect(await loi(thu(s))).toEqual(KHOA);
  });
});

describe('P5-KSO hoá đơn', () => {
  it('đơn đã khoá: không gửi, không gửi lại, không tra, gắn hay sửa số; hộp báo lý do và ẩn việc ghi; danh sách kèm mốc', async () => {
    const s = await ban(), hong = await ban();
    await k.ok(gui(hong)); await chay({ issue: async () => { throw new NCC.InvoiceRejected('X', 'sai'); } });
    await khoa(hong);
    expect(await loi(gui(s))).toEqual(KHOA);
    for (const [viec, body] of [['gui-lai', {}], ['tra-so', {}], ['gan-so', { invoice_no: 'HD1' }], ['sua-so', { invoice_no: 'HD1', reason: 'thay thế' }]] as const) expect([viec, await loi(k.goi('ql', 'POST', `${HOA(hong)}/${viec}`, body))]).toEqual([viec, KHOA]);
    expect(await xem(hong)).toMatchObject({ state: 'issue_error', book_closed: expect.stringContaining('Đã khoá sổ đến'), can_issue: false, can_retry: false, can_lookup: false, can_attach: false, can_amend: false });
    const ds = await k.ok(k.goi('ql', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}`));
    expect(ds.books).toEqual([{ branch: 'CN1', label: expect.stringMatching(/^\d\d:\d\d:\d\d \d\d\/\d\d\/\d{4}$/) }]);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}`))).books).toEqual([]); // chi nhánh khác
  });
  it('đã vào hàng chờ rồi mới khoá sổ: không gọi nhà cung cấp, dừng ở lỗi; bỏ mốc rồi gửi lại thì ra hoá đơn', async () => {
    const s = await ban(); await k.ok(gui(s)); await khoa(s);
    let goi = 0; await chay({ issue: async () => { goi++; throw new Error('không được gọi'); } });
    expect([goi, await xem(s)]).toMatchObject([0, { state: 'issue_error', code: 'BOOK_CLOSED', invoice_no: '' }]);
    await k.ok(dat('')); await k.ok(k.goi('ql', 'POST', `${HOA(s)}/gui-lai`, {})); await chay();
    expect((await xem(s)).state).toBe('done');
  });
  it('lần trước chưa rõ kết quả rồi mới khoá sổ: vẫn tra ra số đã phát hành để giữ, nhưng không gửi cơ quan thuế', async () => {
    const s = await ban(); await k.ok(gui(s));
    const that = NCC.simulatedProvider(String(A)); let thue = 0;
    await chay({ issue: async (r) => { await that.issue(r); throw new Error('socket hang up'); } });
    await khoa(s);
    await pgq('UPDATE kiot_einvoice SET next_at = now() WHERE tenant_id = $1', [A]);
    await chay({ sendTax: async () => { thue++; } });
    const x = await xem(s);
    expect([thue, x.state, x.code, x.invoice_no]).toEqual([0, 'cqt_error', 'BOOK_CLOSED', expect.stringMatching(/^GIALAP/)]);
  });
  it('phiếu trả xét theo giờ của chính phiếu trả, không theo đơn gốc', async () => {
    const s = await ban(); await k.ok(gui(s)); await chay();
    await khoa(s); await nghi(1_100);
    const tra = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'đổi ý', refund_method: 'TM' }));
    const DC = `/kiot/hoa-don/tra/${tra.return_no}`;
    expect(await k.ok(k.goi('ql', 'GET', DC))).toMatchObject({ can_send: true, book_closed: '' });
    await k.ok(dat(vn((await pgq('SELECT created_at FROM kiot_return WHERE return_no = $1 AND tenant_id = $2', [tra.return_no, A]))[0]!.created_at as Date)));
    expect(await loi(k.goi('ql', 'POST', `${DC}/phat-hanh`, {}))).toEqual(KHOA);
    expect(await k.ok(k.goi('ql', 'GET', DC))).toMatchObject({ can_send: false, book_closed: expect.stringContaining(tra.return_no) });
  });
});
