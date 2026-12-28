// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — bản PDF, gửi email, tra mã số thuế. Nhà cung cấp và nguồn tra là GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_500_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js'), MST: typeof import('../src/hoa-don/tra-mst.js');
let Q = '', AO = '';
type Row = Record<string, any>;
type P = ReturnType<typeof import('../src/hoa-don/nha-cung-cap.js').simulatedProvider>;
const ban = (qty = '1') => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty }], payments: [{ method: 'TM', amount: String(100000 * Number(qty)) }] })) as Promise<Row>;
const goi = (s: Row, viec: string, body: object = {}, ten = 'tn') => k.goi(ten, 'POST', `/kiot/hoa-don/don/${s.sale_id}/${viec}`, body);
const doc = (s: Row, viec = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/hoa-don/don/${s.sale_id}${viec}`);
const loi = async (r: ReturnType<typeof goi>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code].filter(Boolean); };
const chay = (hong: Partial<P> = {}) => HD.issueDue(String(A), () => ({ ...NCC.simulatedProvider(String(A)), ...hong }));
/** Vòng nền gửi các thư người bán đã bấm. */
const gui = () => HD.mailDue(String(A), () => NCC.simulatedProvider(String(A)));
const xuat = async (buyer: object, hong: Partial<P> = {}, qty = '1') => { const s = await ban(qty); await k.ok(goi(s, 'phat-hanh', { buyer: { name: '', ...buyer } })); await chay(hong); return s; };
const thu = async (s: Row) => { const x = await k.ok(doc(s)) as Row; return (await pgq(`SELECT emails FROM kiot_einvoice_gia_lap WHERE tenant_id = $1 AND n = $2`, [A, Number(String(x.invoice_no).slice(6))]))[0]?.emails; };
const chu = (r: Row) => Buffer.from(r.content, 'base64').toString('latin1');

beforeAll(async () => {
  k = await khung('kiotgk', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, xa: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js'); MST = await import('../src/hoa-don/tra-mst.js');
  Q = `GK${k.RUN}`;
  await k.quay(A, Q, `KG${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KG${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterAll(() => k?.dong());

describe('P5-HDDT-GK giấy và khách', () => {
  it('PDF: đúng hoá đơn của đơn, chỉ khi đã có số; hoá đơn điều chỉnh của phiếu trả có bản riêng; đơn khác, chi nhánh khác, cửa hàng khác không xem được', async () => {
    const chua = await ban();
    expect(await loi(doc(chua, '/pdf'))).toEqual([409, 'EINVOICE_NO_NUMBER']);
    const s = await xuat({ name: 'Chị Mẫu' }, {}, '2'), x = await k.ok(doc(s)) as Row, r = await k.ok(doc(s, '/pdf')) as Row;
    expect(r).toMatchObject({ filename: `hoa-don-${x.invoice_no}.pdf`, content_type: 'application/pdf' });
    expect(chu(r)).toMatch(/^%PDF-1\.4[\s\S]*%%EOF$/);
    expect(chu(r)).toContain(`so ${x.invoice_no}`);
    expect(chu(r)).toContain('Nguoi mua: Chi Mau');
    const tra = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'đổi ý', refund_method: 'TM' })) as Row;
    expect(await loi(doc(s, `/pdf?return_no=${tra.return_no}`))).toEqual([409, 'EINVOICE_NO_NUMBER']);
    await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/tra/${tra.return_no}/phat-hanh`, {})); await chay();
    const dc = await k.ok(doc(s, `/pdf?return_no=${tra.return_no}`)) as Row;
    expect(dc.filename).toMatch(/^hoa-don-dieu-chinh-GIALAP/);
    expect(chu(dc)).toContain(`Dieu chinh giam cho ${x.invoice_no}`);
    expect((await doc(chua, `/pdf?return_no=${tra.return_no}`)).statusCode).toBe(404);
    expect((await doc(s, '/pdf', 'xa')).statusCode).toBeGreaterThanOrEqual(403);
    expect((await doc(s, '/pdf', 'khac')).statusCode).toBe(404);
  });

  it('xuất xong thì tự gửi email cho khách một lần; email trống thì thôi; gửi lại sau khi cơ quan thuế từ chối cũng chỉ gửi khi xong', async () => {
    const s = await xuat({ email: 'khach@vidu.vn' });
    expect([await thu(s), (await k.ok(doc(s)) as Row).mail]).toEqual([['khach@vidu.vn'], { ok: true, unsure: false, message: 'khach@vidu.vn' }]);
    await chay();
    expect(await thu(s)).toEqual(['khach@vidu.vn']);
    const trong = await xuat({});
    expect([await thu(trong), (await k.ok(doc(trong)) as Row).mail]).toEqual([[], null]);
    const cho = await xuat({ email: 'cho@vidu.vn' }, { sendTax: async () => { throw new NCC.InvoiceRejected('T1', 'Thuế từ chối'); } });
    expect([(await k.ok(doc(cho)) as Row).state, await thu(cho)]).toEqual(['cqt_error', []]);
    expect(await loi(goi(cho, 'email', { emails: ['a@vidu.vn'] }))).toEqual([409, 'EINVOICE_NOT_DONE']);
    await k.ok(goi(cho, 'gui-lai')); await chay();
    expect(await thu(cho)).toEqual(['cho@vidu.vn']);
  });

  it('thư hỏng hoặc treo không đổi trạng thái hoá đơn; báo lại ở hộp để gửi tay', async () => {
    const s = await xuat({ email: 'hong@khong-co.invalid' }), x = await k.ok(doc(s)) as Row;
    expect(x).toMatchObject({ state: 'done', mail: { ok: false, message: expect.stringContaining('hong@khong-co.invalid') } });
    const t = await ban();
    await k.ok(goi(t, 'phat-hanh', { buyer: { name: '', email: 'treo@vidu.vn' } }));
    await HD.issueDue(String(A), () => ({ ...NCC.simulatedProvider(String(A)), email: () => new Promise<void>(() => undefined) }), 300);
    expect(await k.ok(doc(t))).toMatchObject({ state: 'done', mail: { ok: false, unsure: true } });
    expect(await k.ok(goi(t, 'email', { emails: ['tay@vidu.vn'] }))).toEqual({ emails: ['tay@vidu.vn'] });
    await gui();
    expect((await k.ok(doc(t)) as Row).mail).toEqual({ ok: true, unsure: false, message: 'tay@vidu.vn' });
  });

  it('gửi tay tới nhiều email: bỏ trống, bỏ trùng, sai một địa chỉ thì không gửi gì; gửi lại cùng khoá không gửi hai lần', async () => {
    const s = await xuat({});
    expect(await loi(goi(s, 'email', { emails: ['a@vidu.vn', 'sai'] }))).toEqual([400, 'EMAIL_INVALID']);
    expect(await loi(goi(s, 'email', { emails: ['', ' '] }))).toEqual([400, 'EMAIL_EMPTY']);
    await k.ok(goi(s, 'email', { emails: ['a@vidu.vn', 'b@x.invalid'] })); await gui();
    expect([await thu(s), (await k.ok(doc(s)) as Row).mail]).toMatchObject([[], { ok: false, unsure: false }]); // nhà cung cấp từ chối thì báo ở hộp
    const khoa = `gk-${k.RUN}-1`;
    for (let i = 0; i < 2; i++) expect(await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/email`, { emails: ['a@vidu.vn', '', 'a@vidu.vn', 'b@vidu.vn'] }, khoa))).toEqual({ emails: ['a@vidu.vn', 'b@vidu.vn'] });
    await gui();
    expect(await thu(s)).toEqual(['a@vidu.vn', 'b@vidu.vn']);
  });

  it('tra mã số thuế: ra tên và địa chỉ, chi nhánh theo 10 số đầu, nhắc đơn vị ngừng hoạt động; căn cước không đem tra; nguồn hỏng thì gõ tay; có nhớ', async () => {
    expect(await k.ok(k.goi('tn', 'GET', '/kiot/hoa-don/ma-so-thue/0312345678'))).toMatchObject({ found: true, active: true, name: 'CÔNG TY GIẢ LẬP HOẠT ĐỘNG', address: 'Số 1 phố Giả Lập, Hà Nội', message: '' });
    expect(await k.ok(k.goi('tn', 'GET', '/kiot/hoa-don/ma-so-thue/0312345679'))).toMatchObject({ found: true, active: false, message: 'Đơn vị này đang ở trạng thái: Ngừng hoạt động' });
    const hoi: string[] = [], nguon = async (c: string) => { hoi.push(c); return c === '0399999999' ? { name: 'X', address: 'Y', status: '', active: true } : null; };
    expect((await MST.lookupTaxpayer('0399999999-001', nguon, 1000)).found).toBe(true);
    expect((await MST.lookupTaxpayer('0399999999', nguon, 2000)).name).toBe('X');
    expect(hoi).toEqual(['0399999999']);
    expect((await MST.lookupTaxpayer('0399999999', nguon, 25 * 3_600_000)).found).toBe(true);
    expect(hoi).toHaveLength(2);
    expect((await MST.lookupTaxpayer('001099012345', nguon)).message).toContain('căn cước');
    expect((await MST.lookupTaxpayer('12345', nguon)).message).toContain('10 số');
    expect((await MST.lookupTaxpayer('0311111111', nguon)).message).toBe('Mã số thuế không tồn tại.');
    expect(hoi).toHaveLength(3);
    expect(await MST.lookupTaxpayer('0322222222', async () => { throw new Error('mất mạng'); })).toMatchObject({ found: false, message: expect.stringContaining('nhập tay') });
    expect(await MST.lookupTaxpayer('0322222222', () => new Promise(() => undefined), 1, 50)).toMatchObject({ found: false });
    expect((await MST.lookupTaxpayer('0322222222', null)).message).toContain('Chưa nối');
  });
});
