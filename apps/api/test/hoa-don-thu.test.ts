// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 09:06 AM Johnny Chu - Chu Hoàng Anh] L3-THU-NGOAI-GD — gửi email tay và lấy PDF không gọi nhà cung cấp trong giao dịch CSDL. Nhà cung cấp GIẢ LẬP làm chậm theo ý; API và PostgreSQL thử là thật.
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_700_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js'), CN: typeof import('../src/hoa-don/cho-ngan.js');
let Q = '', AO = '', go: (() => void) | null = null;
type Row = Record<string, any>;
type P = ReturnType<typeof import('../src/hoa-don/nha-cung-cap.js').simulatedProvider>;
const doc = (id: string, viec = '') => k.goi('tn', 'GET', `/kiot/hoa-don/don/${id}${viec}`);
const xem = async (id: string) => await k.ok(doc(id)) as Row;
const mail = (id: string, ...emails: string[]) => k.goi('tn', 'POST', `/kiot/hoa-don/don/${id}/email`, { emails });
const thu = async (id: string) => (await pgq('SELECT emails FROM kiot_einvoice_gia_lap WHERE tenant_id = $1 AND n = $2', [A, Number(String((await xem(id)).invoice_no).slice(6))]))[0]?.emails;
const viec = (id: string) => pgq('SELECT m.id::text, m.state FROM kiot_einvoice_mail m JOIN kiot_einvoice e ON e.id = m.einvoice_id JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1 ORDER BY m.id', [id]);
const may = (hong: Partial<P> = {}) => () => ({ ...NCC.simulatedProvider(String(A)), ...hong });
const gui = (hong: Partial<P> = {}, han?: number) => HD.mailDue(String(A), may(hong), han);
const moDong = () => { let mo!: () => void; const cho = new Promise<void>((r) => { mo = r; }); return { cho, mo }; };
/** Đơn đã có hoá đơn xong. */
async function xong(): Promise<string> {
  const s = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] })) as Row;
  await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { name: '' } }));
  await HD.issueDue(String(A), may());
  return s.sale_id as string;
}

beforeAll(async () => {
  k = await khung('kiotthu', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js'); CN = await import('../src/hoa-don/cho-ngan.js');
  Q = `TH${k.RUN}`;
  await k.quay(A, Q, `KH${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterEach(() => { go?.(); go = null; });
afterAll(() => k?.dong());

it('bấm gửi email: chỉ ghi việc, chưa gọi nhà cung cấp; hộp hoá đơn báo đang gửi; vòng nền gửi rồi ghi nhật ký kèm tên người bấm', async () => {
  const id = await xong();
  let goi = 0;
  go = NCC.registerInvoiceProvider(may({ email: async () => { goi++; } }));
  expect((await mail(id, 'a@vidu.vn', 'b@vidu.vn')).statusCode).toBe(200);
  expect([goi, (await xem(id)).mailing, (await xem(id)).mail]).toEqual([0, 'a@vidu.vn, b@vidu.vn', null]);
  go(); go = null;
  expect([await gui(), await thu(id), await gui()]).toEqual([1, ['a@vidu.vn', 'b@vidu.vn'], 0]);
  expect(await xem(id)).toMatchObject({ mailing: '', mail: { ok: true, unsure: false, message: 'a@vidu.vn, b@vidu.vn' } });
  const log = (await k.ok(doc(id, '/nhat-ky')) as Row).items[0];
  expect([log.step, log.outcome, log.actor_name.length > 0]).toEqual(['email', 'sent', true]);
});

it('lúc nhà cung cấp đang gửi thư không có giao dịch nào giữ dòng hoá đơn; hai vòng nền chạy cùng lúc chỉ gửi một lần', async () => {
  const id = await xong(), cua = moDong(), toi = moDong();
  await k.ok(mail(id, 'a@vidu.vn'));
  let goi = 0;
  const cham = gui({ email: async () => { goi++; toi.mo(); await cua.cho; } });
  await toi.cho;
  await pgq('SELECT 1 FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1 FOR UPDATE OF e NOWAIT', [id]); // còn giao dịch giữ dòng thì lệnh này hỏng ngay
  expect([await gui({ email: async () => { goi++; } }), (await viec(id)).map((v) => v.state)]).toEqual([0, ['sending']]);
  cua.mo();
  expect([await cham, goi, (await viec(id)).map((v) => v.state)]).toEqual([1, 1, ['sent']]);
});

it('không rõ thư đã đi chưa thì không tự gửi lại: nhà cung cấp treo, hoặc tiến trình chết giữa chừng; người bán gửi tay lần nữa thì được', async () => {
  const id = await xong();
  await k.ok(mail(id, 'treo@vidu.vn'));
  expect(await gui({ email: () => new Promise<void>(() => undefined) }, 100)).toBe(1);
  expect([(await xem(id)).mail, await gui()]).toEqual([{ ok: false, unsure: true, message: 'treo@vidu.vn: chưa rõ thư đã đi chưa, hỏi khách trước khi gửi lại' }, 0]);
  await k.ok(mail(id, 'chet@vidu.vn'));
  const v = (await viec(id)).at(-1)!;
  await pgq("UPDATE kiot_einvoice_mail SET state = 'sending', started_at = now() - interval '5 minutes' WHERE id = $1", [v.id]);
  expect([await gui(), await thu(id)]).toEqual([0, []]);
  expect(await xem(id)).toMatchObject({ mailing: '', mail: { unsure: true, message: expect.stringContaining('chet@vidu.vn') } });
  await k.ok(mail(id, 'lai@vidu.vn')); await gui();
  expect(await thu(id)).toEqual(['lai@vidu.vn']);
});

it('PDF chậm: trả lời sớm là đang lấy, lần xem sau có tệp, nhà cung cấp chỉ bị gọi một lần; lỗi thì báo và lần sau hỏi lại', async () => {
  const id = await xong(), cua = moDong();
  let goi = 0;
  go = NCC.registerInvoiceProvider(may({ pdf: async () => { goi++; await cua.cho; return Buffer.from('%PDF-cham'); } }));
  const dau = await doc(id, '/pdf');
  expect([dau.statusCode, dau.json().error.details.code]).toEqual([409, 'PDF_PENDING']);
  cua.mo();
  expect([Buffer.from((await k.ok(doc(id, '/pdf')) as Row).content, 'base64').toString(), goi]).toEqual(['%PDF-cham', 1]);
  go(); go = NCC.registerInvoiceProvider(may({ pdf: async () => { goi++; if (goi === 2) throw new Error('mất mạng'); return Buffer.from('%PDF-lai'); } }));
  expect((await doc(id, '/pdf')).json().error.details.code).toBe('PROVIDER_UNAVAILABLE');
  expect([Buffer.from((await k.ok(doc(id, '/pdf')) as Row).content, 'base64').toString(), goi]).toEqual(['%PDF-lai', 3]);
});

it('chờ ngắn: cùng câu hỏi đang chạy thì dùng chung, khác câu hỏi thì gọi riêng', async () => {
  const cua = moDong();
  let goi = 0;
  const hoi = (key: string, ms: number) => CN.shortWait(key, async () => { goi++; await cua.cho; return key; }, ms);
  expect([await hoi('thu:a', 5), await hoi('thu:a', 5), await hoi('thu:b', 5), goi]).toEqual([{ done: false }, { done: false }, { done: false }, 2]);
  cua.mo();
  expect([await hoi('thu:a', 1000), await hoi('thu:b', 1000), goi]).toEqual([{ done: true, value: 'thu:a' }, { done: true, value: 'thu:b' }, 2]);
});
