// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:31 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — nhãn trạng thái, câu lỗi dễ hiểu, địa chỉ màn Gửi thuế.
import { describe, expect, it } from 'vitest';
import { adjustmentAction, ageKey, buyerFault, docActions, errorNote, friendlyKey, previewBuyer, relatedKey, stateKey, youngSkus, type EinvoiceLine } from '../src/model/einvoice/api';
import { adjustmentHash, adjustmentOf, einvoiceHash, einvoiceOf, isEinvoicesHash } from '../src/model/route';
import { saleT } from '../src/i18n/sale';

describe('P5-HDDT-MAN mô hình', () => {
  it('trạng thái: đơn chưa gửi mà toàn hàng không gửi thuế là không cần gửi', () => {
    const vi = saleT('vi'), name = (state: Parameters<typeof stateKey>[0]['state'], all_z = false) => vi(stateKey({ state, all_z }));
    expect(['none', 'queued', 'issued', 'done', 'issue_error', 'cqt_error', 'skipped', 'accounting'].map((s) => name(s as 'none'))).toEqual(['Chưa gửi', 'Đang xử lý', 'Đã phát hành', 'Thành công', 'Lỗi phát hành', 'Lỗi gửi thuế', 'Không cần gửi', 'Chờ kế toán']);
    expect(name('none', true)).toBe('Không cần gửi');
  });
  it('lỗi của nhà cung cấp ra câu dễ hiểu; lỗi lạ giữ nguyên câu gốc; chỉ lỗi người mua khi chưa có số mới mở ô để sửa', () => {
    expect([friendlyKey('UNAVAILABLE', 'fetch failed'), friendlyKey('X', 'Không tìm thấy hoá đơn'), friendlyKey('', 'Thuế suất sai'), friendlyKey('BUYER_TAX_CODE', ''), friendlyKey('', 'Cơ quan thuế chưa chấp nhận hoá đơn gốc'), friendlyKey('E9', 'lạ')])
      .toEqual(['ei_err_network', 'ei_err_not_found', 'ei_err_rate', 'ei_err_buyer', 'ei_err_original', null]);
    expect([buyerFault({ state: 'issue_error', code: 'BUYER_TAX_CODE', message: 'x' }), buyerFault({ state: 'cqt_error', code: 'BUYER_TAX_CODE', message: 'x' })]).toEqual([true, false]);
  });
  // [2026-12-28 12:44 AM Johnny Chu - Chu Hoàng Anh] P5-QUET
  it('đủ các loại lỗi của hệ cũ ra câu dễ hiểu: hoá đơn gốc, không tìm thấy, mã số thuế, thuế suất, mất kết nối, quá chậm, tài khoản, trùng, máy chủ hỏng, không có quyền, dữ liệu sai', () => {
    const vi = saleT('vi'), cau = (m: string) => { const k = friendlyKey('', m); return k ? vi(k).split(':')[0] : m; };
    expect(['Hóa đơn gốc chưa được CQT chấp nhận', 'Không tìm thấy hóa đơn', 'TAX_CODE sai', 'taxPercentage trống', 'cURL error 35: TLS', 'Operation timed out', 'HTTP 401', 'Transaction đã tồn tại', 'HTTP 502', 'HTTP 403 Forbidden', 'HTTP 400'].map(cau)).toEqual([
      'Cơ quan thuế chưa chấp nhận hoá đơn gốc', 'Nhà cung cấp không tìm thấy hoá đơn', 'Thông tin người mua hoặc mã số thuế chưa đúng', 'Thuế suất không hợp lệ', 'Chưa liên lạc được nhà cung cấp hoá đơn', 'Nhà cung cấp hoá đơn trả lời quá chậm',
      'Tài khoản nối nhà cung cấp hoá đơn chưa hợp lệ', 'Hoá đơn có thể đã được phát hành', 'Hệ thống của nhà cung cấp hoá đơn đang hỏng', 'Tài khoản hoá đơn chưa được phép làm việc này', 'Dữ liệu hoá đơn chưa hợp lệ']);
  });
  it('nút theo trạng thái: có số thì PDF, email, sửa số; lỗi thì gửi lại, tra số, gắn số; lỗi người mua thì sửa ô thay cho gửi lại; Kế toán phát hành thì chỉ còn nhật ký', () => {
    const o = { state: 'none' as const, issuer: 'kiot' as const, invoice_no: '', code: '', message: '', can_retry: false, can_lookup: false, can_attach: true, can_amend: false }, loi = { ...o, state: 'issue_error' as const, can_retry: true, can_lookup: true };
    expect([docActions(o), docActions({ ...o, state: 'queued', can_attach: false }), docActions(loi), docActions({ ...loi, code: 'BUYER_TAX_CODE', message: 'x' })]).toEqual([['attach'], ['log'], ['resend', 'lookup', 'attach', 'log'], ['lookup', 'attach', 'log']]);
    expect([docActions({ ...o, state: 'done', invoice_no: '7', can_attach: false, can_amend: true }), docActions({ ...o, state: 'cqt_error', invoice_no: '7', can_attach: false, can_retry: true, can_amend: true }), docActions({ ...o, state: 'accounting', issuer: 'accounting', can_attach: false })])
      .toEqual([['pdf', 'email', 'amend', 'log'], ['pdf', 'amend', 'resend', 'log'], ['log']]);
  });
  it('bản xem trước: ô trống không hiện; không tên không mã số thuế thì in "Bán cho người tiêu dùng"; có mã số thuế mà chưa có tên thật thì báo thiếu tên', () => {
    const b = { tax_code: '', name: '', company: '', address: '', phone: '', email: '' };
    expect([previewBuyer(b), previewBuyer({ ...b, name: 'Khách lẻ', tax_code: '0101243150' }).name]).toEqual([{ name: 'Bán cho người tiêu dùng', rows: [] }, null]);
    expect(previewBuyer({ tax_code: '0101243150', name: 'Chị Hoa', company: 'Công ty Mẫu', address: '1 phố Mẫu', phone: '0900000000', email: ' a@vi-du.test ' }))
      .toEqual({ name: 'Chị Hoa', rows: [['company', 'Công ty Mẫu'], ['tax_code', '0101243150'], ['address', '1 phố Mẫu'], ['phone', '0900000000'], ['email', 'a@vi-du.test']] });
  });
  it('hoá đơn điều chỉnh: nhãn nút theo việc còn phải làm; mỗi phiếu trả một địa chỉ, không lẫn với đơn gốc', () => {
    const vi = saleT('vi');
    expect((['none', 'waiting', 'issue_error', 'cqt_error', 'queued', 'done'] as const).map((s) => vi(adjustmentAction(s)))).toEqual(['Xem trước', 'Kiểm tra hoá đơn gốc', 'Kiểm tra và gửi lại', 'Kiểm tra và gửi lại', 'Xem chi tiết', 'Xem chi tiết']);
    const h = adjustmentHash('TH-2026-0001');
    expect([isEinvoicesHash(h), adjustmentOf(h), einvoiceOf(h), adjustmentOf(einvoiceHash('kiot.sale:01ABC'))]).toEqual([true, 'TH-2026-0001', null, null]);
  });
  it('địa chỉ mở thẳng hoá đơn của một đơn; tải lại trang vẫn đúng', () => {
    const id = 'kiot.sale:01ABC', h = einvoiceHash(id);
    expect([isEinvoicesHash(h), einvoiceOf(h), einvoiceOf('#/gui-thue'), isEinvoicesHash('#/gui-thue-khac')]).toEqual([true, id, null, false]);
  });
  it('hàng dưới 24 tháng: chỉ hỏi lại khi Kiot gửi; cột nhóm tuổi theo đơn, hoá đơn điều chỉnh là dấu gạch', () => {
    const vi = saleT('vi'), dong = (sku: string, under24: boolean) => ({ sku, under24 }) as EinvoiceLine, lines = [dong('A', true), dong('B', false), dong('A', true)];
    expect([youngSkus({ issuer: 'kiot', lines }), youngSkus({ issuer: 'accounting', lines })]).toEqual([['A'], []]);
    expect([true, false, null].map((x) => vi(ageKey(x)))).toEqual(['Có SP dưới 24 tháng', 'Chỉ SP trên 24 tháng', '-']);
  });
  it('cột Ghi chú nói chứng từ liên quan, cột Lỗi nói lỗi; hai cột không lẫn nhau', () => {
    const vi = saleT('vi'), o = { kind: 'sale' as const, sale_no: 'BH1', z_code: '' }, ghi = (x: Parameters<typeof relatedKey>[0]) => { const r = relatedKey(x); return r ? vi(r[0], r[1]) : ''; };
    expect([ghi(o), ghi({ ...o, z_code: 'BH1Z' }), ghi({ ...o, kind: 'adjustment' })]).toEqual(['', 'Có bill Z BH1Z, không gửi thuế', 'Điều chỉnh cho đơn bán BH1']);
    const tim = (q: string) => { const r = relatedKey({ ...o, z_code: 'BH1Z' }, q)!; return vi(r[0], r[1]); }; // [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT
    expect([tim(' bh1z '), tim('BH1')]).toEqual(['BH1Z là phiếu mã Z, không lên hoá đơn. Phiếu bán gốc là BH1', 'Có bill Z BH1Z, không gửi thuế']);
    const loi = (code: string, message: string, all_z = false) => { const e = errorNote({ code, message, all_z }); return 'key' in e ? vi(e.key) : e.text; };
    expect([loi('', ''), loi('', '', true), loi('UNAVAILABLE', 'fetch failed'), loi('E9', 'lạ')]).toEqual(['', 'Toàn hàng không gửi thuế', 'Chưa liên lạc được nhà cung cấp hoá đơn', 'lạ']);
  });
});
