// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:39 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — phiếu chuyển tiền / nộp ngân hàng, HTTP thật trên PostgreSQL.
//   Kỳ vọng lấy từ open-pos@104b3075: cash-transfer-service.php (normalize, get_editable_transfer, list_transfers), cash-fund-service.php:633 (bank_transfer_vouchers),
//   ketoanQuy.ts (ca < 14h, sửa cùng mã version + 1, manual_in gồm tiền nhận). Xác nhận ở đây do khoá máy thử gọi, chưa phải Kế toán thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 970000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>;
const P = '/kiot/quy/chuyen-tien';
const so = async (ten: string, cn: string) => k.ok(k.goi(ten, 'GET', `/kiot/quy?chi_nhanh=${cn}`));
const lap = (ten: string, body: object, idem?: string) => k.goi(ten, 'POST', P, { from_code: 'CN1', to_code: 'HO', to_bank: 'VCB', amount: '500000', ...body }, idem);
const sua = (ten: string, p: { transfer_ref: string; version: number }, body: object) =>
  k.goi(ten, 'POST', `${P}/sua`, { transfer_ref: p.transfer_ref, version: p.version, to_code: 'HO', to_bank: 'VCB', amount: '500000', ...body });
const xacNhan = (ten: string, p: { transfer_ref: string; version: number }, valid = true) =>
  k.goi(ten, 'POST', `${P}/xac-nhan`, { transfer_ref: p.transfer_ref, version: p.version, valid, confirmed_by: 'ketoan:lan', confirmed_at: new Date().toISOString() });
const ds = async (ten: string, cn: string, q = '') => k.ok(k.goi(ten, 'GET', `${P}?chi_nhanh=${cn}${q}`));
const suKien = (ref: string) => pgq('SELECT type, data FROM event_outbox WHERE subject = $1 ORDER BY id', [ref]);
const DM = { branch: [{ code: 'CN1', name: 'Cửa hàng Một' }, { code: 'CN2', name: 'Cửa hàng Hai' }, { code: 'HO', name: 'Văn phòng' }], bank: [{ code: 'VCB', name: 'Vietcombank 001' }],
  reason_payment: [{ code: 'CPCT', name: 'Chi chuyển tiền' }, { code: 'NOPNH', name: 'Nộp ngân hàng' }] };

beforeAll(async () => {
  k = await khung('kiotct', {
    ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn1: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] },
    ngoai: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:quy-xem', 'kiot:quy-ghi'] }, may: { tenant: A, role: 'kiot_thu_ngan', them: ['kiot:quy-ke-toan'] },
    tnb: { tenant: B, role: 'kiot_thu_ngan' }, mayb: { tenant: B, role: 'kiot_thu_ngan', them: ['kiot:quy-ke-toan'] },
  });
  for (const t of [A, B]) { await k.quay(t, `CA${k.RUN}`, `K${k.RUN}`, 'CN1'); await k.quay(t, `CB${k.RUN}`, `K${k.RUN}`, 'CN2'); }
});
afterAll(() => k?.dong());

describe('L4-CHUYEN-TIEN phiếu chuyển tiền', () => {
  it('chưa có danh mục Kế toán ⇒ 400 CATALOG_EMPTY; danh mục chỉ khoá máy nạp được; gửi lại không đổi, mã vắng mặt ngưng dùng', async () => {
    const r = await lap('tn', {});
    expect(r.statusCode).toBe(400);
    expect(r.body).toContain('CATALOG_EMPTY');
    expect((await k.goi('ql', 'PUT', '/kiot/quy/danh-muc', DM)).statusCode).toBe(403);
    expect(await k.ok(k.goi('may', 'PUT', '/kiot/quy/danh-muc', { ...DM, bank: [...DM.bank, { code: 'CU', name: 'Tài khoản cũ' }] }))).toEqual({ branch: 3, bank: 2, reason_payment: 2, reason_receipt: 0 });
    expect(await k.ok(k.goi('may', 'PUT', '/kiot/quy/danh-muc', { bank: DM.bank }))).toEqual({ branch: 3, bank: 1, reason_payment: 2, reason_receipt: 0 });
    expect((await lap('tn', { to_bank: 'CU' })).body).toContain('NOT_IN_CATALOG');
    expect(await k.ok(k.goi('mayb', 'PUT', '/kiot/quy/danh-muc', { branch: [] }))).toMatchObject({ branch: 0 });
  });

  it('form: ngày hôm nay, chi nhánh gửi, lý do mặc định, diễn giải "mã tên nộp tiền doanh số ngày dd/mm/yyyy"', async () => {
    const f = await k.ok(k.goi('tn', 'GET', `${P}/form?chi_nhanh=CN1`));
    const vn = day(0).split('-').reverse().join('/');
    expect(f).toMatchObject({ catalog_ready: true, shifts: ['Ca 1', 'Ca 2'], editing: null, banks: DM.bank, reasons_payment: DM.reason_payment, reasons_receipt: [{ code: 'TPCT', name: 'Phiếu Thu chuyển tiền' }],
      defaults: { from_code: 'CN1', date: day(0), reason_code: 'CPCT', recv_reason_code: 'TPCT', description: `CN1 Cửa hàng Một nộp tiền doanh số ngày ${vn}` } });
    expect(['Ca 1', 'Ca 2']).toContain(f.defaults.shift);
  });

  it('thiếu / trùng chi nhánh, số tiền 0, mã lạ ⇒ 400; không quyền, sai chi nhánh ⇒ 403; không phiếu nào được ghi', async () => {
    for (const [body, code] of [[{ to_code: '' }, 'TO_REQUIRED'], [{ to_code: 'CN1' }, 'SAME_BRANCH'], [{ to_code: 'cn1' }, 'SAME_BRANCH'], [{ amount: '0' }, 'AMOUNT_INVALID'], [{ amount: '10.5' }, 'AMOUNT_INVALID'],
      [{ to_code: 'LA' }, 'NOT_IN_CATALOG'], [{ to_bank: 'ACB' }, 'NOT_IN_CATALOG'], [{ reason_code: 'LA' }, 'NOT_IN_CATALOG']] as const) {
      const r = await lap('tn', body);
      expect([r.statusCode, r.body.includes(code)], JSON.stringify(body) + r.body).toEqual([400, true]);
    }
    expect((await lap('ngoai', {})).statusCode).toBe(403);
    expect((await lap('tn2', {})).body).toContain('BRANCH_OUT_OF_SCOPE');
    expect((await ds('tn', 'CN1')).total).toBe(0);
  });

  it('nộp tiền mặt ⇒ quỹ giảm ngay vào cột nộp, số lẻ vẫn nhận, gửi lại cùng khoá ⇒ một phiếu; rút từ ngân hàng không đụng két', async () => {
    await k.ok(k.goi('tn', 'POST', '/kiot/quy/khoan', { chi_nhanh: 'CN1', entry_type: 'company_float', amount: '3000000' }));
    const p = await k.ok(lap('tn', { amount: '500500', description: 'nộp', shift: 'Ca 1' }, `ct-${k.RUN}`));
    expect((await k.ok(lap('tn', { amount: '500500', description: 'nộp', shift: 'Ca 1' }, `ct-${k.RUN}`))).transfer_ref).toBe(p.transfer_ref);
    expect(p).toMatchObject({ version: 1, from_code: 'CN1', to_code: 'HO', from_bank: '', to_bank: 'VCB', amount: '500500', transfer_date: day(0), reason_code: 'CPCT', recv_reason_code: 'TPCT', shift: 'Ca 1',
      from_bank_label: 'Tiền mặt két', to_label: 'HO — Văn phòng', status: 'pending', status_label: 'Chờ kế toán xác nhận', can_edit: true, created_by: 'user:tn' });
    expect(p.transfer_no).toMatch(/^CT-\d{4}-\d{4}$/);
    await k.ok(lap('tn', { from_bank: 'VCB', to_bank: '', amount: '900000' }));
    const d = await so('tn', 'CN1');
    expect(d).toMatchObject({ balance: '2499500', summary: { deposit: '500500', manual_out: '0' }, vouchers: [{ transfer_ref: p.transfer_ref, code: p.transfer_no, amount: '500500', confirmed: false, note: 'nộp' }] });
    expect((await ds('tn', 'CN1')).total).toBe(2);
    expect(await suKien(p.transfer_ref)).toEqual([{ type: 'kiot.cash-transfer.sent', data: expect.objectContaining({ transfer_ref: p.transfer_ref, version: 1, from_method: 'TM', to_method: 'CK', amount: '500500', ledger: 'post' }) }]);
  });

  it('phiếu nộp là lần nộp gần nhất: đã quá số ngày nhắc ⇒ stale; phiếu trước ngày mở sổ không trừ quỹ nhưng vẫn hiện trong kỳ', async () => {
    const p = await k.ok(lap('tn', { from_code: 'CN2', amount: '100000' }));
    await so('tn', 'CN2');
    await k.ok(k.goi('tn', 'PUT', '/kiot/quy/cai-dat', { chi_nhanh: 'CN2', open_date: day(-9) }));
    await pgq('UPDATE kiot_quy_chuyen SET transfer_date = $2::date WHERE transfer_ref = $1', [p.transfer_ref, day(-5)], true);
    await k.ok(k.goi('tn', 'POST', '/kiot/quy/khoan', { chi_nhanh: 'CN2', entry_type: 'other_in', amount: '1000000' }));
    expect(await so('tn', 'CN2')).toMatchObject({ balance: '900000', status: { code: 'stale', days: 5 } });
    await k.ok(k.goi('tn', 'PUT', '/kiot/quy/cai-dat', { chi_nhanh: 'CN2', open_date: day(-4) }));
    expect(await so('tn', 'CN2')).toMatchObject({ balance: '1000000', status: { code: 'good' }, vouchers: [{ transfer_ref: p.transfer_ref }] });
    const r = await sua('tn', p, {});
    expect([r.statusCode, r.body.includes('TRANSFER_LOCKED')]).toEqual([409, true]); // lập ngày khác ⇒ không sửa
  });

  it('sửa trong ngày: cùng mã, version + 1, quỹ theo số mới; bản cũ ⇒ 409; chi nhánh nhận hoặc ngoài phạm vi không sửa được', async () => {
    const truoc = BigInt((await so('tn', 'CN1')).balance);
    const p = await k.ok(lap('tn1', { to_code: 'CN2', to_bank: '', amount: '300000' }));
    expect((await sua('tn2', p, { amount: '1000' })).statusCode).toBe(403);
    expect((await sua('tn1', p, { from_code: 'CN2', to_code: 'HO' })).statusCode).toBe(403);
    const q = await k.ok(sua('tn1', p, { to_code: 'CN2', to_bank: '', amount: '200000' }));
    expect(q).toMatchObject({ transfer_ref: p.transfer_ref, transfer_no: p.transfer_no, version: 2, amount: '200000', shift: p.shift });
    expect((await sua('tn1', p, { amount: '1000' })).body).toContain('VERSION_STALE');
    expect(BigInt((await so('tn', 'CN1')).balance)).toBe(truoc - 200000n);
    expect((await suKien(p.transfer_ref)).map((e) => (e.data as { version: number }).version)).toEqual([1, 2]);
    const [nhan] = (await ds('tn2', 'CN2')).rows.filter((r: { transfer_ref: string }) => r.transfer_ref === p.transfer_ref);
    expect(nhan).toMatchObject({ from_label: 'CN1 — Cửa hàng Một', can_edit: false });
  });

  it('Kế toán xác nhận ⇒ két bên nhận tiền mặt cộng, phiếu khoá; nhận hai lần không cộng hai; bỏ xác nhận ⇒ trừ lại, sửa được', async () => {
    const [p] = (await ds('tn2', 'CN2')).rows.filter((r: { from_code: string }) => r.from_code === 'CN1');
    const truoc = BigInt((await so('tn', 'CN2')).balance);
    expect((await xacNhan('ql', p)).statusCode).toBe(403);
    expect((await xacNhan('may', { ...p, version: 1 })).body).toContain('VERSION_STALE');
    expect(await k.ok(xacNhan('may', p))).toMatchObject({ status: 'confirmed', status_label: 'Kế toán đã xác nhận', confirmed_by: 'ketoan:lan', can_edit: false });
    await k.ok(xacNhan('may', p));
    expect(BigInt((await so('tn', 'CN2')).balance)).toBe(truoc + 200000n);
    expect((await sua('tn1', p, { amount: '1000' })).body).toContain('TRANSFER_LOCKED');
    expect((await suKien(p.transfer_ref)).filter((e) => e.type === 'kiot.cash-transfer.confirmed')).toHaveLength(1);
    await k.ok(xacNhan('may', p, false));
    expect(BigInt((await so('tn', 'CN2')).balance)).toBe(truoc);
    expect((await k.ok(sua('tn1', p, { to_code: 'CN2', to_bank: '', amount: '200000' }))).version).toBe(3);
  });

  it('lọc danh sách không phân biệt dấu, hoa thường; mới nhất trước; cửa hàng khác không thấy; Open POS đang ghi ⇒ 409', async () => {
    const all = await ds('tn', 'CN1');
    expect(all.rows.map((r: { transfer_no: string }) => r.transfer_no)).toEqual(all.rows.map((r: { transfer_no: string }) => r.transfer_no).sort().reverse());
    expect((await ds('tn', 'CN1', '&to=cua%20hang%20hai')).rows.map((r: { to_code: string }) => r.to_code)).toEqual(['CN2']);
    expect((await ds('tn', 'CN1', '&status=da%20xac%20nhan')).total).toBe(0);
    expect((await ds('tn', 'CN1', '&limit=1')).rows).toHaveLength(1);
    expect((await ds('tnb', 'CN1')).total).toBe(0);
    expect((await k.goi('mayb', 'POST', `${P}/xac-nhan`, { transfer_ref: all.rows[0].transfer_ref, version: 1, confirmed_by: 'x', confirmed_at: new Date().toISOString() })).statusCode).toBe(404);
    await k.ok(k.goi('mayb', 'PUT', '/kiot/quy/danh-muc', DM));
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', '{"cutover":"legacy"}') WHERE id = $1`, [B]);
    const r = await lap('tnb', {});
    expect([r.statusCode, r.body.includes('CUTOVER_NO_SELL')]).toEqual([409, true]);
    expect((await ds('tnb', 'CN1')).total).toBe(0);
    await expect(pgq('DELETE FROM kiot_quy_chuyen WHERE transfer_ref = $1', [all.rows[0].transfer_ref])).rejects.toThrow(/không xoá/);
    await expect(pgq('UPDATE kiot_quy_chuyen SET amount = 1 WHERE transfer_ref = $1', [all.rows[0].transfer_ref])).rejects.toThrow(/version/);
  });
});
