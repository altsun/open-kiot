// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — kiểm sớm phiếu khai loại voucher giấy và cách gọi máy chủ.
import { describe, expect, test } from 'vitest';
import { paperAdminApi, paperBody, paperForm } from '../src/model/voucher/paper-admin';

const x = { ...paperForm(null), ma: ' 50k ', ten: ' Voucher 50K ', menh_gia: '50.000', chi_nhanh: ' cn1 ' };
describe('L2-VOUCHER-GIAY-MAN', () => {
  test('mã và chi nhánh viết hoa, mệnh giá theo cách viết số của cửa hàng, để trống hình thức và chi nhánh được', () => {
    expect(paperBody(x)).toEqual({ body: { ma: '50K', ten: 'Voucher 50K', menh_gia: '50000', hinh_thuc_kt: '', chi_nhanh: 'CN1', dang_dung: true } });
    expect(paperBody({ ...x, chi_nhanh: '' })).toMatchObject({ body: { chi_nhanh: '' } });
  });
  test('chỉ đúng ô phải sửa: mã có dấu, thiếu tên, mệnh giá trống, bằng 0, âm hay có lẻ, hình thức và chi nhánh sai chữ', () => {
    for (const [sua, o] of [[{ ma: 'QUÀ' }, 'code'], [{ ma: 'A'.repeat(21) }, 'code'], [{ ten: ' ' }, 'name'], [{ menh_gia: '' }, 'value'], [{ menh_gia: '0' }, 'value'], [{ menh_gia: '-5' }, 'value'], [{ menh_gia: '10,5' }, 'value'], [{ hinh_thuc_kt: 'mã a' }, 'method'], [{ chi_nhanh: 'A B' }, 'branch']] as const) expect(paperBody({ ...x, ...sua }), o).toEqual({ bad: o });
  });
  test('sửa loại không gửi mã; lập mới gửi mã; dùng đúng khoá đưa vào', async () => {
    const sent: unknown[] = [], api = paperAdminApi(async (id, input, o) => { sent.push([id, input, o?.key]); return {}; }), r = paperBody(x);
    if ('bad' in r) throw new Error(r.bad);
    await api.save(r.body, undefined, 'k1'); await api.save(r.body, '7', 'k2');
    const { ma, ...rest } = r.body;
    expect(sent).toEqual([['kiot.voucher-giay.create', { ma, ...rest }, 'k1'], ['kiot.voucher-giay.update', { id: '7', ...rest }, 'k2']]);
  });
});
