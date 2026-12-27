// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:31 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — nhãn trạng thái, câu lỗi dễ hiểu, địa chỉ màn Gửi thuế.
import { describe, expect, it } from 'vitest';
import { adjustmentAction, ageKey, buyerFault, friendlyKey, stateKey, youngSkus, type EinvoiceLine } from '../src/model/einvoice/api';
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
});
