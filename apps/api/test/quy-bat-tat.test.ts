// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:38 AM Johnny Chu - Chu Hoàng Anh] L4-QUY-BAT — tắt, bật sổ quỹ két qua HTTP và PostgreSQL thật. Kỳ vọng theo open-pos@104b3075:tests/test-quy-rest.php:99-110 (tắt thì 403, bật lại chạy tiếp) và cash-fund-service.php:50-61 (ẩn, không xoá; chuyển tiền giữ lại).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 730000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>, QUAY = '', ITEM = '';
const xem = (ten: string, cn = 'CN1', duoi = '') => k.goi(ten, 'GET', `/kiot/quy${duoi}?chi_nhanh=${cn}`);
const ghi = (ten: string, cn = 'CN1') => k.goi(ten, 'POST', '/kiot/quy/khoan', { chi_nhanh: cn, entry_type: 'company_float', amount: '500000' });
const batTat = (ten: string, on: boolean, cn = 'CN1') => k.goi(ten, 'PUT', '/kiot/quy/bat-tat', { chi_nhanh: cn, on });
const khoan = () => pgq('SELECT entry_ref, amount::int AS amount, deleted_at IS NULL AS con FROM kiot_quy_khoan WHERE tenant_id = $1 ORDER BY id', [A]);
const so = () => pgq('SELECT chi_nhanh, bat, updated_by AS by FROM kiot_quy_so WHERE tenant_id = $1 ORDER BY 1', [A]);

beforeAll(async () => {
  const tn = { tenant: A, role: 'kiot_thu_ngan' }, them = ['kiot:cau-hinh-sua'];
  k = await khung('kiotqb', { chu: { tenant: A, role: 'kiot_quan_ly', them }, chu1: { tenant: A, role: 'kiot_quan_ly', them, branchScope: ['CN1'] }, ql: { tenant: A, role: 'kiot_quan_ly' }, tn, may: { ...tn, them: ['kiot:quy-ke-toan'] }, tnb: { tenant: B, role: 'kiot_thu_ngan' } });
  QUAY = `QA${k.RUN}`;
  for (const t of [A, B]) { await k.quay(t, QUAY, `K${k.RUN}`, 'CN1'); await k.quay(t, `QB${k.RUN}`, `K${k.RUN}`, 'CN2'); }
  ITEM = await k.hang('chu', `TAT${k.RUN}`, `K${k.RUN}`, '10');
});
afterAll(() => k?.dong());

describe('L4-QUY-BAT tắt, bật sổ quỹ', () => {
  it('tắt: xem, xuất Excel, ghi, xoá, cài đặt đều 403 FUND_OFF và không đổi gì; chi nhánh khác, cửa hàng khác, bán hàng, chuyển tiền vẫn chạy; bật lại thì đủ số cũ và tiền bán lúc tắt', async () => {
    const cu = await k.ok(ghi('tn'));
    await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '100000' }]);
    expect((await k.ok(xem('tn'))).balance).toBe('600000');
    expect(await k.ok(batTat('chu', false))).toEqual({ chi_nhanh: 'CN1', on: false });
    const truoc = await khoan();
    for (const r of [await xem('tn'), await xem('chu'), await xem('tn', 'CN1', '/xuat-excel'), await ghi('tn'), await k.goi('tn', 'POST', '/kiot/quy/khoan/xoa', { entry_ref: cu.entry_ref }),
      await k.goi('chu', 'PUT', '/kiot/quy/cai-dat', { chi_nhanh: 'CN1', alert_amount: '1000000' })]) {
      expect([r.statusCode, r.json().error.details]).toEqual([403, { code: 'FUND_OFF', chi_nhanh: 'CN1' }]);
    }
    expect(await khoan()).toEqual(truoc);
    expect((await xem('tn', 'CN2')).statusCode).toBe(200);
    expect((await xem('tnb')).statusCode).toBe(200);

    await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '100000' }]);
    await k.ok(k.goi('may', 'PUT', '/kiot/quy/danh-muc', { branch: [{ code: 'CN1', name: 'Một' }, { code: 'HO', name: 'Văn phòng' }], bank: [{ code: 'VCB', name: 'Vietcombank' }], reason_payment: [{ code: 'CPCT', name: 'Chi chuyển tiền' }] }));
    await k.ok(k.goi('tn', 'POST', '/kiot/quy/chuyen-tien', { from_code: 'CN1', to_code: 'HO', to_bank: 'VCB', amount: '50000' }));

    await k.ok(batTat('chu', true));
    const d = await k.ok(xem('tn'));
    expect(d).toMatchObject({ open_date: day(0), balance: '650000', summary: { cash_sale: '200000', deposit: '50000', company_float: '500000' }, settings: { alert_amount: '20000000' } });
    expect(d.entries.map((e: { entry_ref: string }) => e.entry_ref)).toEqual([cu.entry_ref]);
    await k.ok(ghi('tn'));
  });

  it('chỉ người có quyền sửa cấu hình, trong phạm vi chi nhánh; bấm lại không đổi thêm; tắt trước lần xem đầu cũng được', async () => {
    const truoc = await so();
    expect([(await batTat('tn', false)).statusCode, (await batTat('ql', false)).statusCode, (await batTat('chu1', false, 'CN2')).statusCode, (await batTat('chu', false, 'LA')).statusCode]).toEqual([403, 403, 403, 404]);
    expect(await so()).toEqual(truoc);
    await pgq('DELETE FROM kiot_quy_so WHERE tenant_id = $1 AND chi_nhanh = $2', [A, 'CN2'], true);
    await k.ok(batTat('chu', false, 'CN2')); await k.ok(batTat('chu', false, 'CN2'));
    expect(await so()).toEqual([{ chi_nhanh: 'CN1', bat: true, by: 'user:chu' }, { chi_nhanh: 'CN2', bat: false, by: 'user:chu' }]);
    expect((await xem('tn', 'CN2')).statusCode).toBe(403);
    expect((await ghi('tn', 'CN2')).statusCode).toBe(403);
  });
});
