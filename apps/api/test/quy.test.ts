// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:09 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két theo chi nhánh, HTTP thật trên PostgreSQL (open-pos /cash-fund).
// [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — theo open-pos: xem lần đầu chốt ngày mở sổ = hôm nay; thu ngân ghi / xoá / cài đặt được; xoá không cần lý do;
//   tiền mặt bán / hoàn chỉ cộng từ ngày mở sổ, chỉ quầy thuộc chi nhánh; CSDL chặn sửa khoản; cửa hàng khác, chi nhánh khác, một người ghi.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 950000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>;
let QUAY = '', QUAY2 = '', ITEM = '';
const so = async (ten: string, q = '') => k.ok(k.goi(ten, 'GET', `/kiot/quy?chi_nhanh=CN1${q}`));
const ghi = (ten: string, body: object, idem?: string) => k.goi(ten, 'POST', '/kiot/quy/khoan', { chi_nhanh: 'CN1', ...body }, idem);
const xoa = (ten: string, body: object) => k.goi(ten, 'POST', '/kiot/quy/khoan/xoa', body);
const caiDat = (ten: string, body: object) => k.goi(ten, 'PUT', '/kiot/quy/cai-dat', { chi_nhanh: 'CN1', ...body });
const suKien = (ref: string) => pgq(`SELECT type, data FROM event_outbox WHERE subject = $1 ORDER BY id`, [ref]);

beforeAll(async () => {
  const them = ['kiot:cau-hinh-sua'];
  k = await khung('kiotqy', {
    ql: { tenant: A, role: 'kiot_quan_ly', them }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] },
    ngoai: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:quy-xem', 'kiot:quy-ghi'] }, qlb: { tenant: B, role: 'kiot_quan_ly', them },
  });
  const KHO = `Q${k.RUN}`;
  QUAY = `QA${k.RUN}`; QUAY2 = `QB${k.RUN}`;
  for (const t of [A, B]) { await k.quay(t, QUAY, KHO, 'CN1'); await k.quay(t, QUAY2, KHO, 'CN2'); }
  ITEM = await k.hang('ql', `NUOC${k.RUN}`, KHO, '50');
});
afterAll(() => k?.dong());

describe('L4-QUY sổ quỹ két', () => {
  let floatRef = '';

  it('xem lần đầu: chốt ngày mở sổ = hôm nay, số dư 0, tình trạng tốt, 30 ngày tới hôm nay, đủ năm loại khoản', async () => {
    const d = await so('tn');
    expect(d).toMatchObject({ chi_nhanh: 'CN1', open_date: day(0), balance: '0', opening_balance: '0', before_open: true, from: day(-29), to: day(0), rows: [], entries: [], entries_before: [],
      status: { code: 'good', tone: 'good', label: 'Quỹ đang ở trạng thái tốt' }, settings: { alert_amount: '20000000', alert_days: 3 } });
    expect(d.entry_types.map((x: { key: string }) => x.key)).toEqual(['company_float', 'opening_cash', 'other_in', 'bank_deposit', 'other_out']);
  });

  it('không có quyền kiot:quy-* ⇒ 403 cả bốn việc; phạm vi chi nhánh khác ⇒ 403 BRANCH_OUT_OF_SCOPE', async () => {
    for (const r of [await k.goi('ngoai', 'GET', '/kiot/quy?chi_nhanh=CN1'), await ghi('ngoai', { entry_type: 'other_in', amount: '1000' }),
      await xoa('ngoai', { entry_ref: `kiot.fund:${'0'.repeat(26)}` }), await caiDat('ngoai', { alert_days: 5 })]) expect(r.statusCode).toBe(403);
    const r = await ghi('tn2', { entry_type: 'other_in', amount: '1000' });
    expect(r.statusCode).toBe(403);
    expect(r.body).toContain('BRANCH_OUT_OF_SCOPE');
  });

  it('ghi tay: sai bước 1.000 / tương lai / ngày không có / loại lạ ⇒ 400; thu ngân ghi công ty cấp quỹ ngày trước; gửi lại cùng khoá ⇒ cùng khoản', async () => {
    for (const [body, code] of [[{ entry_type: 'other_in', amount: '1500500' }, 'AMOUNT_STEP'], [{ entry_type: 'other_in', amount: '1000', entry_date: day(1) }, 'FUTURE_DATE'],
      [{ entry_type: 'other_in', amount: '1000', entry_date: '2026-02-30' }, 'DATE_INVALID'], [{ entry_type: 'luong', amount: '1000' }, 'ENTRY_TYPE_INVALID']] as const) {
      const r = await ghi('tn', body);
      expect(r.statusCode).toBe(400);
      expect(r.body).toContain(code);
    }
    const body = { entry_type: 'company_float', amount: '2000000', entry_date: day(-10), note: ' Công ty giao quỹ thối ' };
    const r = await k.ok(ghi('tn', body, `qy-${k.RUN}-float`));
    floatRef = r.entry_ref;
    expect(r).toMatchObject({ type_label: 'Công ty cấp quỹ', direction: 'in', amount: '2000000', entry_date: day(-10), note: 'Công ty giao quỹ thối', created_by: 'user:tn' });
    expect(r.entry_code).toMatch(/^QUY-\d{4}-\d{4}$/);
    expect((await k.ok(ghi('tn', body, `qy-${k.RUN}-float`))).entry_ref).toBe(floatRef);
    expect((await so('tn')).balance).toBe('2000000');
    expect(await suKien(floatRef)).toEqual([{ type: 'kiot.fund.entry.created', data: expect.objectContaining({ entry_ref: floatRef, chi_nhanh: 'CN1', amount: '2000000', direction: 'in', ledger: 'post' }) }]);
  });

  it('tiền mặt ở quầy thuộc chi nhánh tự cộng; QR, quầy chi nhánh khác, đơn trước ngày mở sổ không; hoàn tiền mặt trừ', async () => {
    const cu = await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '100000' }]);
    await pgq(`UPDATE kiot_sale_payment SET created_at = created_at - interval '1 day' WHERE sale_id = (SELECT id FROM kiot_sale WHERE tenant_id = $1 AND sale_no = $2)`, [A, cu.sale_no], true);
    expect((await so('tn')).balance).toBe('2000000');
    await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '40000', tendered: '50000' }, { method: 'QR', amount: '60000' }]);
    await k.ban('tn', QUAY2, ITEM, [{ method: 'TM', amount: '100000' }]);
    const no = (await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '100000' }])).sale_no;
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: QUAY, sale_no: no, refund_method: 'TM', reason: 'lỗi', lines: [{ line_key: '1', qty: '1' }] }));
    const d = await so('tn');
    expect(d).toMatchObject({ balance: '2040000', summary: { cash_sale_today: '140000', cash_sale: '140000', cash_refund: '100000', company_float: '2000000' } });
    expect(d.rows[0]).toMatchObject({ date: day(0), opening: '2000000', cash_sale: '140000', cash_refund: '100000', closing: '2040000' });
    // lùi ngày mở sổ ⇒ kéo theo doanh thu ngày đó
    expect((await k.ok(caiDat('tn', { open_date: day(-1) }))).open_date).toBe(day(-1));
    expect((await so('tn')).balance).toBe('2140000');
  });

  it('cài đặt: ngày mở sổ tương lai ⇒ 400, không lưu gì; 0 bỏ qua; quá 60 ngày lấy 60; vượt mốc tiền ⇒ too_much; nộp ngân hàng ghi tay vào cột nộp', async () => {
    expect((await caiDat('tn', { open_date: day(1), alert_days: 9 })).statusCode).toBe(400);
    expect(await k.ok(caiDat('tn', { alert_amount: '0', alert_days: 0 }))).toEqual({ chi_nhanh: 'CN1', open_date: day(-1), alert_amount: '20000000', alert_days: 3 });
    expect(await k.ok(caiDat('tn', { alert_amount: '2100000', alert_days: 90 }))).toMatchObject({ alert_amount: '2100000', alert_days: 60 });
    expect((await so('tn')).status).toMatchObject({ code: 'too_much', note: 'Trong két đang trên 2.100.000đ. Gom lại và tạo phiếu chuyển quỹ cho an toàn.' });
    await k.ok(ghi('tn', { entry_type: 'bank_deposit', amount: '2000000' }));
    const d = await so('tn');
    expect(d).toMatchObject({ balance: '140000', status: { code: 'good' }, summary: { deposit: '2000000', manual_out: '0' } });
  });

  it('kỳ xem sau ngày ghi: khoản cũ nằm ở "trước kỳ" và trong tồn đầu; khoảng ngược kéo về một ngày', async () => {
    const d = await so('tn', `&from=${day(0)}&to=${day(-5)}`);
    expect(d).toMatchObject({ from: day(-5), to: day(-5), opening_balance: '2000000', rows: [] });
    expect(d.entries_before.map((x: { entry_ref: string }) => x.entry_ref)).toEqual([floatRef]);
  });

  it('xoá mềm không cần lý do; số dư tính lại, quỹ âm báo; xoá lần hai ⇒ 404; CSDL chặn sửa khoản đã ghi', async () => {
    await k.ok(xoa('tn', { entry_ref: floatRef }));
    expect(await so('tn')).toMatchObject({ balance: '-1860000', status: { code: 'negative', tone: 'danger' } });
    expect((await xoa('tn', { entry_ref: floatRef })).statusCode).toBe(404);
    expect((await suKien(floatRef)).map((e) => e.type)).toEqual(['kiot.fund.entry.created', 'kiot.fund.entry.deleted']);
    const con = (await so('tn')).entries[0].entry_ref;
    await expect(pgq('UPDATE kiot_quy_khoan SET amount = 1000 WHERE entry_ref = $1', [con])).rejects.toThrow(/chỉ xoá mềm/);
    await expect(pgq('DELETE FROM kiot_quy_khoan WHERE entry_ref = $1', [con])).rejects.toThrow(/chỉ xoá mềm/);
    expect((await xoa('tn2', { entry_ref: con })).body).toContain('BRANCH_OUT_OF_SCOPE');
    // cửa hàng B không thấy, không xoá được
    expect(await so('qlb')).toMatchObject({ balance: '0', entries: [] });
    expect((await xoa('qlb', { entry_ref: con })).statusCode).toBe(404);
  });

  it('nhiều chi nhánh mà không chọn ⇒ 400 BRANCH_REQUIRED; chi nhánh không có quầy ⇒ 404', async () => {
    expect((await k.goi('tn', 'GET', '/kiot/quy')).body).toContain('BRANCH_REQUIRED');
    expect((await k.goi('tn', 'GET', '/kiot/quy?chi_nhanh=CN9')).statusCode).toBe(404);
  });

  it('Open POS đang ghi (legacy) ⇒ Kiot chỉ xem, không ghi / xoá khoản (một người ghi)', async () => {
    await k.ok(k.goi('qlb', 'POST', '/kiot/quy/khoan', { chi_nhanh: 'CN1', entry_type: 'other_in', amount: '1000' }));
    const ref = (await so('qlb')).entries[0].entry_ref;
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', '{"cutover":"legacy"}') WHERE id = $1`, [B]);
    for (const r of [await ghi('qlb', { entry_type: 'other_in', amount: '1000' }), await xoa('qlb', { entry_ref: ref })]) {
      expect(r.statusCode).toBe(409);
      expect(r.body).toContain('CUTOVER_NO_SELL');
    }
    expect((await so('qlb')).balance).toBe('1000');
  });
});
