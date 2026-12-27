// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] P4-3KV — kéo danh mục chuyển tiền và xác nhận đã nhận tiền từ Kế toán. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Khuôn trả lời chép từ open-ketoan@e387cf7f4: branch.repository.ts:18, bank-account.routes.ts:46, posting-config.routes.ts:53, document.service.ts:937-952.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_810_000 + (Date.now() % 9000), T = String(ID);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop, pull: typeof import('../src/ke-toan/keo-ve.js').pullShop;
interface Phieu { transfer_ref: string; version: number; confirmed_by?: string | null }
const BODY = { to_code: 'HO', to_bank: 'VCB', amount: '500000', shift: 'Ca 1', reason_code: 'NOP', description: 'Nộp tiền' };
const lapRaw = () => k.goi('ql', 'POST', '/kiot/quy/chuyen-tien', { from_code: 'CN1', ...BODY });
const lap = (): Promise<Phieu> => k.ok(lapRaw());
const suaRaw = (p: Phieu, body: object = {}) => k.goi('ql', 'POST', '/kiot/quy/chuyen-tien/sua', { transfer_ref: p.transfer_ref, version: p.version, ...BODY, ...body });
const send = async () => { await pump(T); await skipWait(T); await deliver(T); };
const stale = () => q("UPDATE kiot_ke_toan_danh_muc SET updated_at = now() - interval '11 minutes' WHERE tenant_id = $1", [T]);
const codes = async () => (await q<{ x: string }>("SELECT kind || ':' || code || ':' || name AS x FROM kiot_ke_toan_danh_muc WHERE tenant_id = $1 AND active ORDER BY 1", [T])).map((r) => r.x);
const slip = async (p: Phieu) => (await q<{ confirmed_by: string | null; at: string | null }>("SELECT confirmed_by, to_char(confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS at FROM kiot_quy_chuyen WHERE transfer_ref = $1", [p.transfer_ref]))[0]!;
const events = async (p: Phieu) => (await q<{ type: string }>("SELECT type FROM event_outbox WHERE subject = $1 AND type LIKE 'kiot.cash-transfer.%confirmed' ORDER BY seq", [p.transfer_ref])).map((r) => r.type.split('.').pop());
const YES = { confirmedBy: 'ke-toan@vi-du.test', confirmedAt: '2026-12-27T03:04:05.000Z', valid: true };
const catalog = () => { fake.lists = {
  '/api/v1/branches': [{ code: 'CN1', name: 'Một', isActive: true }, { code: 'HO', name: 'Văn phòng', isActive: true }, { code: 'CU', name: 'Đã đóng', isActive: false }, { code: 'chi nhánh 9', name: 'Mã lạ', isActive: true }],
  '/api/v1/bank-accounts': [{ code: 'VCB', bankName: 'Vietcombank', accountNo: '001', branchCode: null, isActive: true }],
  '/api/v1/posting/reasons': [{ code: 'NOP', name: 'Nộp ngân hàng', kind: 'payment', isActive: true }, { code: 'NHAN', name: 'Nhận tiền', kind: 'receipt', isActive: true }, { code: 'KHAC', name: 'Bút toán khác', kind: 'journal', isActive: true }],
}; };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkeo', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:ke-toan-gui'] } });
  await k.quay(ID, `KV${k.RUN}`, `K${k.RUN}`, 'CN1');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  pull = (await import('../src/ke-toan/keo-ve.js')).pullShop;
  fake = await new FakeKetoan().start();
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => { fake.reset(); catalog(); });

describe('danh mục chuyển tiền', () => {
  it('chưa nối thì không kéo gì; nối rồi kéo về là lập được phiếu, đúng loại, bỏ mã ngừng dùng và mã không giữ được', async () => {
    expect(await pull(T)).toEqual({ catalog: false, confirmed: 0, unconfirmed: 0, errors: [] });
    expect((await lapRaw()).body).toContain('CATALOG_EMPTY');
    await connect(T, fake.url, 'kt_keo_danh_muc_0000000000');
    expect(await pull(T)).toMatchObject({ catalog: true, errors: [] });
    expect(await codes()).toEqual(['bank:VCB:Vietcombank 001', 'branch:CN1:Một', 'branch:HO:Văn phòng', 'reason_payment:NOP:Nộp ngân hàng', 'reason_receipt:NHAN:Nhận tiền']);
    expect((await lap()).version).toBe(1);
  });
  it('mười phút mới kéo lại; Kế toán ngừng một ngân hàng thì phiếu mới không chọn được nữa', async () => {
    fake.lists['/api/v1/bank-accounts'] = [{ code: 'VCB', bankName: 'Vietcombank', accountNo: '001', isActive: false }];
    expect((await pull(T)).catalog).toBe(false);
    await stale();
    expect((await pull(T)).catalog).toBe(true);
    expect((await lapRaw()).body).toContain('CATALOG_EMPTY');
    catalog(); await stale(); await pull(T);
    expect((await lapRaw()).statusCode).toBeLessThan(300);
  });
  it('khoá thiếu quyền hoặc Kế toán tắt: giữ danh mục đang có, không ngắt việc gửi', async () => {
    const before = await codes();
    fake.denied = '/api/v1/posting/reasons'; await stale();
    expect(await pull(T)).toMatchObject({ catalog: false, errors: ['HTTP_403: Khoá thiếu quyền'] });
    expect(await codes()).toEqual(before);
    expect((await q('SELECT 1 FROM kiot_accounting_shop WHERE tenant_id = $1 AND paused_at IS NULL AND failures = 0', [T]))).toHaveLength(1);
    fake.denied = ''; await pull(T);
  });
});

describe('xác nhận đã nhận tiền', () => {
  it('chưa tới Kế toán thì chưa hỏi; xác nhận về một lần, phiếu khoá sửa; Kế toán bỏ xác nhận thì sửa lại được', async () => {
    const p = await lap();
    fake.confirmations.set(p.transfer_ref, YES);
    await pull(T);
    expect(fake.asked.flat()).not.toContain(p.transfer_ref);
    await send();
    expect(await pull(T)).toMatchObject({ confirmed: 1, unconfirmed: 0 });
    expect(await slip(p)).toEqual({ confirmed_by: 'ke-toan@vi-du.test', at: '2026-12-27 03:04' });
    expect(await pull(T)).toMatchObject({ confirmed: 0, unconfirmed: 0 });
    expect(await events(p)).toEqual(['confirmed']);
    expect((await suaRaw(p, { amount: '600000' })).statusCode).toBeGreaterThanOrEqual(400);
    fake.confirmations.delete(p.transfer_ref);
    expect(await pull(T)).toMatchObject({ confirmed: 0, unconfirmed: 1 });
    expect(await slip(p)).toEqual({ confirmed_by: null, at: null });
    expect(await events(p)).toEqual(['confirmed', 'unconfirmed']);
    expect((await suaRaw(p, { amount: '600000' })).statusCode).toBeLessThan(300);
  });
  it('xác nhận không còn khớp nội dung ở Kế toán (valid = false) thì không tính', async () => {
    const p = await lap(); await send();
    fake.confirmations.set(p.transfer_ref, { ...YES, valid: false });
    expect(await pull(T)).toMatchObject({ confirmed: 0 });
    expect((await slip(p)).confirmed_by).toBeNull();
  });
  it('phiếu vừa sửa, bản mới chưa tới Kế toán: xác nhận của bản cũ không khoá bản mới; sửa đúng lúc đang hỏi cũng vậy', async () => {
    const p = await lap(); await send();
    fake.confirmations.set(p.transfer_ref, YES);
    const { KetoanApiAdapter } = await import('../src/ke-toan/http.js');
    let edited: Phieu | undefined;
    const during = await pull(T, (c) => { const real = new KetoanApiAdapter(c); return { async list(path) { const rows = await real.list(path); if (path.includes('receipt-confirmations')) edited ??= await k.ok(suaRaw(p, { amount: '700000' })); return rows; } }; });
    expect(edited?.version).toBe(2);
    expect(during.confirmed).toBe(0);
    expect((await slip(p)).confirmed_by).toBeNull();
    fake.asked = [];
    await pull(T);
    expect(fake.asked.flat()).not.toContain(p.transfer_ref);
    await send(); // bản 2 đã tới: xác nhận lúc này là của bản 2
    expect(await pull(T)).toMatchObject({ confirmed: 1 });
  });
  it('bản mới gửi mà mất trả lời: chưa biết Kế toán đã nhận thì chưa hỏi xác nhận', async () => {
    const p = await lap(); await send();
    fake.confirmations.set(p.transfer_ref, YES); // xác nhận của bản 1
    await k.ok(suaRaw(p, { amount: '800000' }));
    fake.faults = ['chet-truoc']; await send();
    expect(await pull(T)).toMatchObject({ confirmed: 0 });
    expect(fake.asked.flat()).not.toContain(p.transfer_ref);
  });
  it('Kế toán hỏng lúc hỏi: xác nhận đã có giữ nguyên, không bị coi là bỏ xác nhận', async () => {
    const p = await lap(); await send();
    fake.confirmations.set(p.transfer_ref, YES);
    await pull(T);
    fake.denied = '/api/v1/documents/receipt-confirmations';
    expect(await pull(T)).toMatchObject({ unconfirmed: 0, errors: ['HTTP_403: Khoá thiếu quyền'] });
    expect((await slip(p)).confirmed_by).toBe(YES.confirmedBy);
  });
  it('tạm dừng thì không gọi Kế toán', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/tam-dung', { reason: 'thử tạm dừng' }));
    fake.asked = []; await stale();
    expect(await pull(T)).toEqual({ catalog: false, confirmed: 0, unconfirmed: 0, errors: [] });
    expect(fake.asked).toEqual([]);
    await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/tiep-tuc', {}));
  });
  it('nhiều phiếu: chia lượt hỏi 100 mã, hỏi đủ mọi phiếu, địa chỉ lượt đầy dưới 8.000 ký tự', async () => {
    const [one] = await q<{ transfer_ref: string }>('SELECT transfer_ref FROM kiot_quy_chuyen WHERE tenant_id = $1 AND confirmed_at IS NULL LIMIT 1', [T]);
    const cols = (await q<{ c: string }>("SELECT string_agg(quote_ident(column_name), ', ') AS c FROM information_schema.columns WHERE table_name = 'kiot_quy_chuyen' AND column_name NOT IN ('id', 'transfer_ref', 'transfer_no')"))[0]!.c;
    await q(`INSERT INTO kiot_quy_chuyen (transfer_ref, transfer_no, ${cols}) SELECT 'kiot.cash-transfer:' || lpad(n::text, 26, '0'), 'N' || n, ${cols} FROM kiot_quy_chuyen, generate_series(1, 250) n WHERE transfer_ref = $1`, [one!.transfer_ref]);
    await q(`INSERT INTO kiot_accounting_delivery (tenant_id, doc_ref, doc_type, version, source_version, business_date, ledger, status, next_step) SELECT tenant_id, transfer_ref, 'cash_transfer', 1, version, transfer_date, 'post', 'posted', 'none' FROM kiot_quy_chuyen WHERE tenant_id = $1 AND transfer_no LIKE 'N%' AND transfer_ref LIKE 'kiot.cash-transfer:0000%'`, [T]);
    fake.asked = [];
    const { KetoanApiAdapter } = await import('../src/ke-toan/http.js'), urls: string[] = [];
    await pull(T, (c) => { const real = new KetoanApiAdapter(c); return { list: (path) => { urls.push(c.baseUrl + path); return real.list(path); } }; });
    expect(fake.asked[0]).toHaveLength(100);
    expect(Math.max(...fake.asked.map((a) => a.length))).toBe(100);
    expect(one!.transfer_ref).toHaveLength(45); // mã thật dài bằng mã gieo
    expect(Math.max(...urls.map((u) => u.length))).toBeLessThan(8_000);
    expect(new Set(fake.asked.flat().filter((r) => r.includes(':0000'))).size).toBe(250);
  });
});
