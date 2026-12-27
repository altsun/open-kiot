// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — luật cấu hình nhận tiền QR: ngân hàng, loại ảnh theo nội dung, thứ bắt buộc, nhóm ở bảng tổng hợp
import { describe, expect, it } from 'vitest';
import { findQrBank, qrAccountNumber, qrGroups, QR_BANKS, qrImageProblem, qrImageType, QR_IMAGE_MAX, qrMissing } from '../src/index.js';

const b = (...x: (number | string)[]) => new Uint8Array(x.flatMap((v) => (typeof v === 'number' ? [v] : [...v].map((c) => c.charCodeAt(0)))));
describe('cấu hình QR', () => {
  it('ngân hàng: 41 nơi nhận như POS, mã BIN không trùng, mã lạ thì không có', () => {
    expect([QR_BANKS.length, new Set(QR_BANKS.map((x) => x.bin)).size, findQrBank('970415')?.name, findQrBank('970436')?.code, findQrBank('000000')]).toEqual([41, 41, 'VietinBank', 'VCB', null]);
    expect(QR_BANKS.every((x) => /^\d{6}$/.test(x.bin) && x.code && x.name)).toBe(true);
  });
  it('loại ảnh theo nội dung: JPG, PNG, WEBP, GIF; tệp khác đổi đuôi, ảnh HEIC của iPhone, tệp cụt đều không nhận', () => {
    expect([b(0xff, 0xd8, 0xff, 0xe0), b(0x89, 'PNG', 13, 10, 26, 10, 0), b('RIFF', 1, 2, 3, 4, 'WEBPVP8 '), b('GIF89a'), b('GIF87a')].map(qrImageType)).toEqual(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/gif']);
    expect([b('%PDF-1.7'), b('<svg xmlns'), b(0, 0, 0, 24, 'ftypheic'), b('RIFF', 1, 2, 3, 4, 'WAVEfmt '), b(0xff, 0xd8), b('GIF88a'), b()].map(qrImageType)).toEqual(Array(7).fill(null));
  });
  it('ảnh quá 8MB, tệp rỗng, sai loại có câu báo riêng nêu đúng ảnh; đúng 8MB thì nhận', () => {
    const jpg = (n: number) => { const x = new Uint8Array(n); x.set([0xff, 0xd8, 0xff]); return x; };
    expect(qrImageProblem('Ảnh mã QR', jpg(QR_IMAGE_MAX))).toBeNull();
    expect([qrImageProblem('Ảnh mã QR', jpg(QR_IMAGE_MAX + 1)), qrImageProblem('Ảnh mã QR', b())]).toEqual(['Ảnh mã QR: lớn hơn 8MB. Chụp lại hoặc giảm dung lượng ảnh.', 'Ảnh mã QR: tệp rỗng, chọn lại ảnh.']);
    expect(qrImageProblem('Ảnh phiếu bán hàng', b('%PDF'))).toContain('Ảnh phiếu bán hàng: chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF');
  });
  it('thứ bắt buộc: hai ảnh và ba ô người điền, đúng thứ tự; chỉ có khoảng trắng cũng là thiếu', () => {
    expect(qrMissing({})).toEqual(['qr_image', 'bill_image', 'submitter_name', 'contact_phone', 'submitter_role']);
    expect(qrMissing({ qr_image: true, bill_image: false, submitter_name: 'Lan', contact_phone: '  ', submitter_role: 'Thu ngân' })).toEqual(['bill_image', 'contact_phone']);
    expect(qrAccountNumber(' 0123-456 789.ab ')).toBe('0123456789ab');
  });
  it('nhóm ở bảng tổng hợp: đủ hai ảnh, thiếu từng ảnh, chưa gửi, đã đồng ý', () => {
    expect([qrGroups({ hasQr: false, hasBill: false, status: '' }), qrGroups({ hasQr: true, hasBill: true, status: 'pending' }), qrGroups({ hasQr: true, hasBill: true, status: 'approved' }), qrGroups({ hasQr: false, hasBill: true, status: 'rejected' }), qrGroups({ hasQr: true, hasBill: false, status: 'pending' })])
      .toEqual([['missing'], ['full'], ['full', 'approved'], ['no_qr'], ['no_bill']]);
  });
});
