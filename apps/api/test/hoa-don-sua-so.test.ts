// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:56 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — tra số, gắn số đã lập bù, tự ghi số và ngày hoá đơn. Nhà cung cấp GIẢ LẬP; API và PostgreSQL thử là thật.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_480_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let Q = '', AO = '';
type Row = Record<string, any>;
type P = ReturnType<typeof import('../src/hoa-don/nha-cung-cap.js').simulatedProvider>;
const ban = () => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] })) as Promise<Row>;
const goi = (s: Row, viec: string, body: object = {}, ten = 'tn') => k.goi(ten, 'POST', `/kiot/hoa-don/don/${s.sale_id}/${viec}`, body);
const xem = (s: Row, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don/don/${s.sale_id}`));
const loi = async (r: ReturnType<typeof goi>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code].filter(Boolean); };
const log = async (s: Row) => (await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}/nhat-ky`))).items as Row[];
const cam = async (): Promise<never> => { throw new Error('không được phát hành'); };
/** Chạy việc nền với nhà cung cấp giả lập, thay hàm nào thì hỏng hàm đó. */
const chay = (hong: Partial<P> = {}) => HD.issueDue(String(A), () => ({ ...NCC.simulatedProvider(String(A)), ...hong }));
/** Hoá đơn ai đó lập tay trên trang của nhà cung cấp, không qua Kiot. */
// [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — nhà cung cấp giả lập ghi sổ của cửa hàng A nên gọi trong ngữ cảnh cửa hàng A, như vòng nền
const lapTay = async (gross: string) => (await (await import('@bizcity/platform/core/request-context')).withRequestContext({ requestId: 'thu', correlationId: 'thu', tenantId: String(A) }, () => NCC.simulatedProvider(String(A)).issue({ txnId: randomUUID(), docNo: 'TAY', buyer: { tax_code: '', name: 'Khách', company: '', address: '', phone: '', email: '' }, lines: [], net: gross, tax: '0', gross }))).invoiceNo;
/** Đơn có hoá đơn bị nhà cung cấp từ chối. */
const loiPhatHanh = async () => { const s = await ban(); await k.ok(goi(s, 'phat-hanh', { buyer: { name: '' } })); await chay({ issue: async () => { throw new NCC.InvoiceRejected('E1', 'Chưa hợp lệ'); } }); return s; };
const xuatXong = async () => { const s = await ban(); await k.ok(goi(s, 'phat-hanh', { buyer: { name: '' } })); await chay(); return s; };

beforeAll(async () => {
  k = await khung('kiotss', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  Q = `SS${k.RUN}`;
  await k.quay(A, Q, `KS${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KS${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterAll(() => k?.dong());

describe('P5-HDDT-SS sửa số hoá đơn', () => {
  it('tra số theo mã giao dịch: có thì lấy số đó, chưa có thì báo; không bao giờ phát hành', async () => {
    const s = await ban(), goc = NCC.simulatedProvider(String(A));
    await k.ok(goi(s, 'phat-hanh', { buyer: { name: '' } }));
    expect(await loi(goi(s, 'tra-so'))).toEqual([409, 'NOTHING_TO_LOOKUP']);
    await chay({ issue: async (r) => { await goc.issue(r); throw new NCC.InvoiceRejected('E1', 'Nhà cung cấp báo lỗi nhưng đã tạo'); } });
    expect(await xem(s)).toMatchObject({ state: 'issue_error', can_lookup: true, can_attach: true, can_amend: false });
    expect(await k.ok(goi(s, 'tra-so'))).toMatchObject({ state: 'queued', can_lookup: false });
    await chay({ issue: cam });
    expect(await xem(s)).toMatchObject({ state: 'done', invoice_no: expect.stringMatching(/^GIALAP/), can_lookup: false });
    const t = await loiPhatHanh();
    await k.ok(goi(t, 'tra-so')); await chay({ issue: cam });
    expect(await xem(t)).toMatchObject({ state: 'issue_error', code: 'INVOICE_NOT_FOUND', can_retry: true, can_issue: true });
    await k.ok(goi(t, 'gui-lai')); await chay(); // sau khi tra không có thì gửi lại vẫn phát hành được
    expect((await xem(t)).state).toBe('done');
  });

  it('gắn số đã lập bên nhà cung cấp: tra có thật mới gắn, không gửi lại; đơn chưa từng gửi cũng gắn được; khác tổng tiền thì nhắc', async () => {
    const s = await ban(), so = await lapTay('100000');
    await k.ok(goi(s, 'gan-so', { invoice_no: so.toLowerCase() })); await chay({ issue: cam, sendTax: cam });
    expect(await xem(s)).toMatchObject({ state: 'done', invoice_no: so, invoice_date: day(0), message: '' });
    expect(await loi(goi(s, 'gan-so', { invoice_no: so }))).toEqual([409, 'EINVOICE_ISSUED']);
    const t = await loiPhatHanh();
    await k.ok(goi(t, 'gan-so', { invoice_no: 'GIALAP9999999' })); await chay({ issue: cam });
    expect(await xem(t)).toMatchObject({ state: 'issue_error', code: 'INVOICE_NOT_FOUND', invoice_no: '' });
    await k.ok(goi(t, 'gan-so', { invoice_no: so })); await chay({ issue: cam });
    expect(await xem(t)).toMatchObject({ state: 'issue_error', code: 'INVOICE_NO_USED' });
    const lech = await lapTay('90000');
    await k.ok(goi(t, 'gan-so', { invoice_no: lech })); await chay({ issue: cam });
    expect(await xem(t)).toMatchObject({ state: 'done', invoice_no: lech, code: 'AMOUNT_DIFF', message: expect.stringContaining('90000') });
  });

  it('chưa liên lạc được khi gắn số: lần trước chưa rõ kết quả thì vẫn giữ là chưa rõ, không cho sửa nội dung rồi phát hành', async () => {
    const s = await ban(), goc = NCC.simulatedProvider(String(A));
    await k.ok(goi(s, 'phat-hanh', { buyer: { name: '' } }));
    await chay({ issue: async (r) => { await goc.issue(r); throw new Error('mất mạng'); } });
    await pgq("UPDATE kiot_einvoice SET state = 'issue_error', next_step = 'none', attempts = 0 WHERE tenant_id = $1 AND state = 'queued'", [A]); // như đã hết số lần thử
    await k.ok(goi(s, 'gan-so', { invoice_no: 'GIALAP9999999' })); await chay({ issue: cam });
    expect(await xem(s)).toMatchObject({ state: 'issue_error', can_issue: false });
    expect(await loi(goi(s, 'phat-hanh', { buyer: { name: '' } }))).toEqual([409, 'EINVOICE_UNCERTAIN']);
    await k.ok(goi(s, 'gui-lai')); await chay({ issue: cam });
    expect((await xem(s)).state).toBe('done');
  });

  it('hoá đơn thay thế, sửa ngày: quản lý, có lý do, không ngày tương lai, không trùng số; nhật ký ghi số cũ và số mới', async () => {
    const s = await xuatXong(), cu = (await xem(s)).invoice_no, khac = (await xem(await xuatXong())).invoice_no, sua = (body: object, ten = 'ql') => goi(s, 'sua-so', { reason: 'Kế toán lập thay thế', ...body }, ten);
    expect([(await xem(s)).can_amend, (await xem(s, 'ql')).can_amend, (await sua({ invoice_no: 'C26TTT1' }, 'tn')).statusCode]).toEqual([false, true, 403]);
    expect([(await sua({})).statusCode, (await sua({ invoice_no: 'C26TTT1', reason: '' })).statusCode, await loi(sua({ invoice_date: day(1) })), await loi(sua({ invoice_no: khac }))]).toEqual([400, 400, [400, 'DATE_FUTURE'], [409, 'INVOICE_NO_USED']]);
    expect(await k.ok(sua({ invoice_no: `C26T${k.RUN}` }))).toMatchObject({ state: 'done', invoice_no: `C26T${k.RUN}`, invoice_date: day(0) });
    expect(await k.ok(sua({ invoice_date: day(-1) }))).toMatchObject({ state: 'done', invoice_no: `C26T${k.RUN}`, invoice_date: day(-1) });
    const nk = (await log(s)).map((x) => x.message).join('|');
    expect(nk).toContain(`${cu} → C26T${k.RUN}`); expect(nk).toContain('Kế toán lập thay thế');
    // [2027-01-01 01:08 AM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — created_at là giờ UTC, day() là ngày Việt Nam: so thẳng thì trượt từ 0 đến 7 giờ sáng ngày 1/1
    const lap = new Date((await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`))).created_at);
    expect(new Date(lap.getTime() + 7 * 3_600_000).toISOString().slice(0, 4)).toBe(day(0).slice(0, 4)); // đơn bán không đổi ngày
  });

  it('tự ghi số cho hoá đơn chưa có số: ghi xong còn gửi cơ quan thuế; người ngoài phạm vi không làm được', async () => {
    const s = await loiPhatHanh();
    expect(await k.ok(goi(s, 'sua-so', { invoice_no: `TAY${k.RUN}`, reason: 'Thấy trên trang nhà cung cấp' }, 'ql'))).toMatchObject({ state: 'issued', invoice_no: `TAY${k.RUN}` });
    await chay({ issue: cam });
    expect((await xem(s)).state).toBe('done');
    const t = await loiPhatHanh();
    for (const viec of ['tra-so', 'gan-so', 'sua-so']) expect([viec, (await goi(t, viec, { invoice_no: 'ABC1', reason: 'thử xem' }, 'tn2')).statusCode, (await goi(t, viec, { invoice_no: 'ABC1', reason: 'thử xem' }, 'khac')).statusCode]).toEqual([viec, 403, 404]);
    expect((await xem(t)).state).toBe('issue_error');
  });

  // [2026-12-27 09:09 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — số tự ghi nhầm trùng số nhà cung cấp cấp cho đơn khác
  const soSau = async () => `GIALAP${String(Number((await lapTay('1')).slice(6)) + 1).padStart(7, '0')}`;
  const ghiNham = (a: Row, so: string) => goi(a, 'sua-so', { invoice_no: so, reason: 'Ghi nhầm số' }, 'ql');

  it('nhà cung cấp cấp đúng số đã ghi nhầm ở đơn khác: dừng ở lỗi nói rõ số và đơn đang giữ, đơn sau vẫn chạy, gửi lại không phát hành thêm; sửa đơn kia xong thì lấy được số', async () => {
    const a = await xuatXong(), so = await soSau();
    await k.ok(ghiNham(a, so));
    const b = await ban(), c = await ban();
    for (const s of [b, c]) await k.ok(goi(s, 'phat-hanh', { buyer: { name: '' } }));
    await chay();
    const vuong = { state: 'issue_error', code: 'INVOICE_NO_USED', invoice_no: '', can_issue: false, can_retry: true };
    expect(await xem(b)).toMatchObject(vuong);
    expect((await xem(b)).message).toContain(so); expect((await xem(b)).message).toContain(a.sale_no);
    expect((await xem(c)).state).toBe('done');
    for (const viec of ['gui-lai', 'tra-so']) { await k.ok(goi(b, viec)); await chay({ issue: cam }); expect(await xem(b)).toMatchObject(vuong); }
    expect(await loi(goi(b, 'phat-hanh', { buyer: { name: '' } }))).toEqual([409, 'EINVOICE_UNCERTAIN']);
    await k.ok(ghiNham(a, `DUNG${k.RUN}`));
    await k.ok(goi(b, 'gui-lai')); await chay({ issue: cam });
    expect(await xem(b)).toMatchObject({ state: 'done', invoice_no: so, code: '' });
  });

  it('tự ghi số và nhà cung cấp trả số cùng lúc: chỉ một đơn giữ số, không lượt nào hỏng', async () => {
    const goc = NCC.simulatedProvider(String(A));
    for (let i = 0; i < 6; i++) {
      const a = await xuatXong(), b = await ban();
      await k.ok(goi(b, 'phat-hanh', { buyer: { name: '' } }));
      let ghi: ReturnType<typeof ghiNham> | undefined, so = '';
      await chay({ issue: async (r) => { const x = await goc.issue(r); so = x.invoiceNo; ghi = ghiNham(a, so).then((r) => r); /* gửi đi ngay, không đợi lúc await */ await new Promise((d) => setTimeout(d, i * 4)); return x; } });
      const ma = (await ghi!).statusCode, giu = [await xem(a), await xem(b)].filter((x) => x.invoice_no === so).length;
      expect([giu, ma === 200 ? (await xem(b)).code : ma]).toEqual([1, ma === 200 ? 'INVOICE_NO_USED' : 409]);
    }
  });
});
