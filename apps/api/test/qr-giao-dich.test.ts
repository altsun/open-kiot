// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — mã VietQR của đơn, hỏi ngân hàng, tự nhận tiền và danh sách giao dịch, qua API thật trên PostgreSQL thử với cổng ngân hàng giả lập.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';
import { findTransfer, registerBankGateway, type BankQuery } from '../src/qr/cong.js';

const A = 1_240_000 + (Date.now() % 9000), kho = mkdtempSync(join(tmpdir(), 'kiot-gd-'));
process.env.DATA_DIR = kho;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', Q2 = '', AO = '', go = () => {};
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.from('x')]).toString('base64');
const gd = (o: Row = {}): any => ({ id: '9', number: 'FT9', time: '27-12-2026 10:00:00', amount: '100000', description: '', status: '00', direction: '', customer: 'NGUOI THU', account: '', virtual_account: '', branch: '', terminal: '', method: 'QR', ...o });
/** Cổng giả lập: trả danh sách đang có, ghi lại các câu hỏi. */
const hoi: BankQuery[] = [];
let sao: Row[] = [], hong = false;
const noi = () => { go = registerBankGateway({ name: 'Ngân hàng thử', detailUrl: (id) => `https://vi-du.test/gd/${id}`, async list(q) { hoi.push(q); if (hong) throw new Error('mật'); return { total: sao.length, rows: sao.slice(q.page * q.size, (q.page + 1) * q.size) as never }; } }); };
const ban = (o: Row = {}, quay = Q): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'QR', amount: '100000' }], qr_wait: true, ...o }));
const maQr = (s: Row, ten = 'tn') => k.goi(ten, 'GET', `/kiot/ban-hang/${s.sale_id}/qr/ma`), xem = (s: Row): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}/qr`));
const kiem = (s: Row): Promise<Row> => k.ok(k.goi('tn', 'POST', `/kiot/ban-hang/${s.sale_id}/qr/kiem`, {}));
const ds = (o: Row = {}, quay = Q) => k.goi('tn', 'GET', `/kiot/giao-dich-ngan-hang?${new URLSearchParams({ quay, from: day(0), to: day(0), ...o })}`);
const ma = async (r: ReturnType<typeof ds>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? x.json().error?.code ?? '']; };
const thu = (s: Row) => pgq('SELECT p.method_code AS m, p.amount::int AS a, p.reference AS r FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id WHERE s.tenant_id = $1 AND s.doc_ref = $2', [A, s.sale_id]);
/** Bỏ kết quả dùng chung trong 3 giây. */
const moi = () => { go(); noi(); };

beforeAll(async () => {
  k = await khung('kiotgd', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] } });
  Q = `GA${k.RUN}`; Q2 = `GB${k.RUN}`;
  await k.quay(A, Q, `KG${k.RUN}`, 'CN1'); await k.quay(A, Q2, `KG${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `GD${k.RUN}`, `KG${k.RUN}`, '100');
});
afterEach(() => { go(); hoi.length = 0; sao = []; hong = false; });
afterAll(async () => { await k?.dong(); rmSync(kho, { recursive: true, force: true }); });

describe('L2-QR-GD mã QR của đơn', () => {
  it('chưa gửi, chưa duyệt, thiếu tài khoản thì chưa có mã và nói rõ phải làm gì; duyệt rồi thì có', async () => {
    const s = await ban(), sang = (): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/qr/san-sang?quay=${Q}`));
    expect([(await sang()).reason, await ma(maQr(s))]).toEqual(['NOT_SENT', [409, 'QR_NOT_SENT']]);
    const gui = (o: Row): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/cau-hinh-qr', { quay: Q, submitter_name: 'A', contact_phone: '0900000001', submitter_role: 'Thu ngân', qr_image: { file_name: 'a.png', data: PNG }, bill_image: { file_name: 'b.png', data: PNG }, confirm: true, ...o }));
    const duyet = (c: Row) => k.ok(k.goi('ql', 'POST', `/kiot/cau-hinh-qr/${c.id}/duyet`, { status: 'approved', note: '', submit_count: c.submit_count }));
    const c1 = await gui({});
    expect(await ma(maQr(s))).toEqual([409, 'QR_NOT_APPROVED']);
    await duyet(c1);
    expect([(await sang()).ready, await ma(maQr(s))]).toEqual([false, [409, 'QR_NO_ACCOUNT']]);
    await duyet(await gui({ bank_bin: '970415', account_number: '1020304050', account_holder: 'CUA HANG THU' }));
    expect(await sang()).toMatchObject({ ready: true, account: { bank_name: 'VietinBank', account_number: '1020304050' }, auto_check: false });
    const m = await k.ok(maQr(s));
    expect(m).toMatchObject({ sale_no: s.sale_no, amount: '100000', auto_check: false, expires_at: s.qr.expires_at });
    expect(m.payload).toContain('5406100000'); expect(m.payload).toContain('1020304050'); expect(m.content).toBe(`TT QR ${s.sale_no.replace(/[^A-Z0-9]/gi, '').toUpperCase()} CN1`);
    expect(await xem(s)).toMatchObject({ state: 'off' });
    expect((await maQr(s, 'tn2')).statusCode).toBe(403);
  });

  it('ngân hàng báo có đúng mã đúng tiền: máy tự chốt đơn một lần, ghi mã giao dịch; gọi lại không thu thêm', async () => {
    noi();
    const s = await ban();
    expect(await xem(s)).toMatchObject({ state: 'none' });
    sao = [gd({ id: '1', amount: '99000', description: `CT ${s.sale_no}` })]; moi();
    expect(await kiem(s)).toMatchObject({ check: { state: 'mismatch', txn: { amount: '99000' }, message: expect.stringContaining('99.000đ, đơn cần 100.000đ') }, sale: null });
    expect(await thu(s)).toEqual([]);
    sao.push(gd({ id: '2', number: 'FT2', description: `MB.TT QR ${s.sale_no} CN1.` })); moi();
    const r = await kiem(s);
    expect([r.check.state, r.sale.sale_status, r.sale.qr.source, r.sale.qr.payment_ref]).toEqual(['match', 'confirmed', 'bank', 'FT2']);
    expect(await kiem(s)).toEqual({ check: { state: 'paid', message: '', txn: null }, sale: null });
    expect(await thu(s)).toEqual([{ m: 'QR', a: 100000, r: 'FT2' }]);
    expect(await ma(maQr(s))).toEqual([409, 'QR_NOTHING_DUE']);
  });

  it('hai máy cùng hỏi: một lần gọi ngân hàng, một khoản thu; đơn đã huỷ thì không nhận', async () => {
    noi();
    const s = await ban(), h = await ban();
    sao = [gd({ number: 'FT3', description: s.sale_no }), gd({ number: 'FT4', description: h.sale_no })];
    const r = await Promise.all([kiem(s), kiem(s), xem(s), xem(h)]);
    expect([hoi.length, r[0]!.sale?.sale_status ?? r[0]!.check.state, r[3]!.state]).toEqual([1, 'confirmed', 'match']);
    expect(await thu(s)).toHaveLength(1);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${h.sale_id}/huy`, {}));
    expect([await kiem(h), await thu(h)]).toEqual([{ check: { state: 'closed', message: '', txn: null }, sale: null }, []]);
  });

  // [2026-12-28 01:33 AM Johnny Chu - Chu Hoàng Anh] L2-QR-CHO
  it('ngân hàng chậm: trả lời đang hỏi sau một giây, giao dịch CSDL đã đóng, chưa thu; có kết quả thì lần hỏi sau tự chốt, vẫn một lần gọi', async () => {
    let tra = (_: Row): void => {}, goi = 0;
    const cham = new Promise<Row>((ok) => { tra = ok; }), s = await ban();
    go = registerBankGateway({ name: 'Ngân hàng chậm', list: () => { goi++; return cham as never; } });
    const t0 = Date.now(), r = await Promise.all([kiem(s), xem(s)]);
    expect([r[0]!.check.state, r[0]!.sale, r[1]!.state, Date.now() - t0 < 4000]).toEqual(['checking', null, 'checking', true]);
    expect(await ma(ds())).toEqual([409, 'BANK_SLOW']);
    expect(await pgq("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state LIKE 'idle in transaction%' AND now() - xact_start > interval '900 milliseconds'")).toEqual([{ n: 0 }]);
    expect([(await xem(s)).state, goi, await thu(s)]).toEqual(['checking', 2, []]); // một lần quét đơn, một lần xem danh sách; hỏi lại khi còn đang chờ quá 3 giây cũng không gọi thêm
    tra({ total: 1, rows: [gd({ number: 'FT5', description: s.sale_no })] });
    expect((await kiem(s)).sale.sale_status).toBe('confirmed');
    expect([goi, (await k.ok(ds())).rows.length, await thu(s)]).toEqual([2, 1, [{ m: 'QR', a: 100000, r: 'FT5' }]]);
    await k.ok(ds()); // đã xem kết quả rồi thì bấm tìm lại là hỏi mới, không đưa danh sách cũ
    expect(goi).toBe(3);
  });
  it('hai người xem hai trang danh sách cùng lúc: mỗi trang một câu hỏi, không lẫn kết quả', async () => {
    const hoiTrang: number[] = [];
    go = registerBankGateway({ name: 'Hơi chậm', list: async (q) => { hoiTrang.push(q.size); await new Promise((r) => setTimeout(r, 700)); return { total: 15, rows: Array.from({ length: Math.min(15, q.size) }, (_, i) => gd({ number: `FT${i}` })) } as never; } });
    const [a, b] = await Promise.all([k.ok(ds({ size: '10' })), k.ok(ds({ size: '20' }))]);
    expect([a.rows.length, b.rows.length, hoiTrang.sort()]).toEqual([10, 15, [10, 20]]);
  });
  it('máy chủ khởi động lại giữa lúc đang hỏi: đơn vẫn chờ, chưa thu; hỏi lại từ đầu thì chốt được', async () => {
    const s = await ban();
    go = registerBankGateway({ name: 'Treo', list: () => new Promise(() => {}) });
    expect((await kiem(s)).check.state).toBe('checking');
    expect([(await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`))).sale_status, await thu(s)]).toEqual(['awaiting_payment', []]);
    sao = [gd({ number: 'FT6', description: s.sale_no })]; moi(); // bộ nhớ trống như tiến trình mới
    expect((await kiem(s)).sale.sale_status).toBe('confirmed');
    expect(await thu(s)).toEqual([{ m: 'QR', a: 100000, r: 'FT6' }]);
  });

  it('phần còn nợ của đơn: có mã đúng số còn nợ, nhưng không tự nhận tiền', async () => {
    noi();
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử' }));
    const s = await ban({ payments: [{ method: 'TM', amount: '30000' }], qr_wait: false, debt: '70000', partner_phone: '0976000001', partner_name: 'Khách' });
    sao = [gd({ amount: '70000', description: s.sale_no })];
    expect(await k.ok(maQr(s))).toMatchObject({ amount: '70000', expires_at: null, auto_check: false });
    expect(await kiem(s)).toMatchObject({ check: { state: 'off' }, sale: null });
  });
});

describe('L2-QR-GD giao dịch thanh toán', () => {
  it('chưa nối cổng, khoảng ngày sai, cửa hàng chưa duyệt tài khoản, ngân hàng hỏng: báo rõ, không lộ lỗi trong', async () => {
    expect(await ma(ds())).toEqual([409, 'BANK_NOT_CONNECTED']);
    noi();
    expect([await ma(ds({ from: day(0), to: day(-1) })), await ma(ds({ to: day(1) })), await ma(ds({ size: '101' })), await ma(ds({}, Q2))]).toEqual([[400, 'DATE_RANGE'], [400, 'DATE_RANGE'], [400, 'VALIDATION_ERROR'], [409, 'QR_NOT_SENT']]);
    expect(hoi).toEqual([]);
    hong = true;
    const r = await ds();
    expect([r.statusCode, r.json().error.details.code, r.body.includes('mật')]).toEqual([409, 'BANK_UNAVAILABLE', false]);
  });
  it('phân trang ở ngân hàng, đúng tài khoản của cửa hàng, có đường dẫn chi tiết', async () => {
    noi(); sao = Array.from({ length: 12 }, (_, i) => gd({ id: String(i) }));
    const p = await k.ok(ds({ page: '1', size: '10' }));
    expect([p.total, p.page, p.size, p.rows.map((r: Row) => [r.id, r.detail_url])]).toEqual([12, 1, 10, [['10', 'https://vi-du.test/gd/10'], ['11', 'https://vi-du.test/gd/11']]]);
    expect(hoi).toEqual([{ tenantId: String(A), branch: 'CN1', bin: '970415', account: '1020304050', from: day(0), to: day(0), page: 1, size: 10 }]);
  });
  it('tìm tiền qua nhiều trang; kết quả dùng chung 3 giây rồi hỏi lại; ngân hàng treo thì thôi chờ', async () => {
    noi(); sao = [...Array.from({ length: 150 }, (_, i) => gd({ id: String(i) })), gd({ id: 'x', description: 'HD77' })];
    const q = { tenantId: '1', branch: '', bin: '970415', account: '1', from: day(0), to: day(0) };
    expect(await findTransfer(q, 'HD77', '100000', 1000)).toMatchObject({ state: 'match' });
    await findTransfer(q, 'HD77', '100000', 3500);
    expect(hoi.map((x) => x.page)).toEqual([0, 1]);
    await findTransfer(q, 'HD77', '100000', 4500);
    expect(hoi).toHaveLength(4);
    go(); go = registerBankGateway({ name: 'Treo', list: () => new Promise(() => {}) });
    vi.useFakeTimers();
    try {
      const cho = findTransfer(q, 'HD77', '1', 1000);
      await vi.advanceTimersByTimeAsync(1000); expect(await cho).toBe('checking');
      await vi.advanceTimersByTimeAsync(7000); await expect(findTransfer(q, 'HD77', '1', 9000)).rejects.toMatchObject({ details: { code: 'BANK_UNAVAILABLE' } });
      // mỗi trang 6 giây, còn nhiều trang: dừng sau 15 giây
      let trang = 0; go(); go = registerBankGateway({ name: 'Chậm', list: () => new Promise((ok) => { trang++; setTimeout(() => ok({ total: 5000, rows: Array.from({ length: 100 }, () => gd()) as never }), 6000); }) });
      void findTransfer(q, 'HD77', '1', 1000); await vi.advanceTimersByTimeAsync(60_000);
      expect(trang).toBe(3);
    } finally { vi.useRealTimers(); }
  });
});
