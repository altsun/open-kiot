// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — luật thuần của màn Cấu hình QR: đọc ảnh, thứ còn thiếu, nhãn, lọc, tìm, tệp Excel
import { describe, expect, it } from 'vitest';
import { QR_IMAGE_MAX } from '@open-kiot/retail-kernel';
import { formOf, inFilter, isOverviewHash, isQrSetupHash, missingIn, progress, readPicked, searchShops, statusOf, type QrConfig, type QrShop } from '../src/model/qr-config/api';
import { qrWorkbook } from '../src/model/qr-config/excel';

const cfg = (o: Partial<QrConfig> = {}): QrConfig => ({ id: '1', branch: 'CN1', has_qr: true, has_bill: true, submitter_name: 'Lan', submitter_role: 'Thu ngân', contact_phone: '0900000001', bill_shop_name: 'Mẹ và Bé Đồng Tâm', bill_address: '1 Đường Thử', bill_phone: '', bank_bin: '970415', bank_code: 'ICB', bank_name: 'VietinBank',
  account_number: '0012345678901234', account_holder: 'NGUYEN THU', shop_note: '', submitted_by_name: 'Lan', submitted_at: '2026-12-27T03:00:00.000Z', submit_count: 1, status: 'pending', admin_note: '', reviewed_by_name: '', reviewed_at: null, ...o });
const shop = (branch: string, config: QrConfig | null, groups: QrShop['groups']): QrShop => ({ branch, counters: [`Q${branch}`], config, groups });
const SHOPS = [shop('CN1', cfg({ status: 'approved' }), ['full', 'approved']), shop('CN2', cfg({ has_bill: false, bill_shop_name: '=1+1 <b>', account_number: '777', shop_note: 'dòng 1\ndòng 2' }), ['no_bill']), shop('CN3', null, ['missing'])];
const png = [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10];

describe('màn Cấu hình QR', () => {
  it('địa chỉ: màn của cửa hàng và bảng tổng hợp', () => {
    expect(['#/cau-hinh-qr', '#/cau-hinh-qr/tong-hop', '#/cau-hinh-qrx'].map((h) => [isQrSetupHash(h), isOverviewHash(h)])).toEqual([[true, false], [true, true], [false, false]]);
  });
  it('đọc ảnh: xét theo nội dung, báo đúng ảnh nào sai, quá 8MB thì không đọc; base64 đúng cả với tệp lớn', async () => {
    const ok = await readPicked('Ảnh mã QR', new File([new Uint8Array([...png, ...Array(70_000).fill(7)])], 'a.png'));
    expect('picked' in ok && [ok.picked.file_name, atob(ok.picked.data).length, atob(ok.picked.data).charCodeAt(70_007)]).toEqual(['a.png', 70_008, 7]);
    expect(await readPicked('Ảnh phiếu', new File(['%PDF'], 'b.png', { type: 'image/png' }))).toMatchObject({ problem: expect.stringContaining('Ảnh phiếu ("b.png"): chỉ nhận ảnh JPG') });
    const big = { name: 'c.jpg', size: QR_IMAGE_MAX + 1, arrayBuffer: () => { throw new Error('không được đọc'); } } as unknown as File;
    expect(await readPicked('Ảnh mã QR', big)).toMatchObject({ problem: expect.stringContaining('lớn hơn 8MB') });
  });
  it('thứ còn thiếu: ảnh đã gửi thì không phải chọn lại; form mở lại đúng chữ đã gửi', () => {
    const v = formOf(cfg({ has_bill: false })), picked = { file_name: 'x', data: '', bytes: new Uint8Array() };
    expect([v.submitter_name, v.bank_bin, formOf(null).submitter_name]).toEqual(['Lan', '970415', '']);
    expect([missingIn(cfg({ has_bill: false }), v, {}), missingIn(cfg({ has_bill: false }), v, { bill_image: picked }), missingIn(null, { ...v, submitter_role: ' ' }, { qr_image: picked })]).toEqual([['bill_image'], [], ['bill_image', 'submitter_role']]);
  });
  it('trạng thái, lọc, tỷ lệ, tìm không dấu theo tên trên phiếu, số tài khoản, quầy', () => {
    expect([statusOf(null), statusOf(cfg({ has_qr: false, has_bill: false })), statusOf(cfg({ has_bill: false, status: 'approved' })), statusOf(cfg({ status: 'rejected' })), statusOf(cfg())]).toEqual(['none', 'no_qr', 'no_bill', 'rejected', 'pending']);
    expect([SHOPS.filter((s) => inFilter(s, 'all')).length, progress(SHOPS), progress([]), progress([SHOPS[0]!])]).toEqual([3, 33, 0, 100]);
    const tim = (x: Parameters<typeof searchShops>[1], q: string) => searchShops(SHOPS, x, q).map((s) => s.branch);
    expect([tim('all', 'dong tam'), tim('all', ' 777 '), tim('all', 'qcn3'), tim('missing', '777'), tim('approved', ''), tim('no_qr', '')]).toEqual([['CN1'], ['CN2'], ['CN3'], [], ['CN1'], []]);
  });
  it('Excel: ba trang, số tài khoản giữ số 0 đầu, chữ của cửa hàng không thành thẻ hay công thức, màu theo trạng thái; trang rỗng thì bỏ', () => {
    const x = qrWorkbook(SHOPS, (s) => s.slice(0, 10), '27/12/2026'), trang = (s: string) => [...s.matchAll(/<Worksheet ss:Name="([^"]+)"/g)].map((m) => m[1]);
    expect([trang(x), trang(qrWorkbook([SHOPS[0]!], (s) => s, '')), trang(qrWorkbook([SHOPS[2]!], (s) => s, ''))]).toEqual([['TỔNG HỢP', 'ĐÃ GỬI ĐỦ', 'CÒN THIẾU'], ['TỔNG HỢP', 'ĐÃ GỬI ĐỦ'], ['TỔNG HỢP', 'CÒN THIẾU']]);
    expect(x).toContain('<Data ss:Type="String">0012345678901234</Data>');
    expect([x.includes('<b>'), x.includes('ss:Formula'), x.includes('=1+1 &#60;b&#62;'), x.includes('dòng 1&#10;dòng 2')]).toEqual([false, false, true, true]);
    expect([x.match(/ss:StyleID="none"><Data ss:Type="String">CHƯA GỬI/g)?.length, x.match(/ss:StyleID="approved"><Data ss:Type="String">ĐÃ ĐỒNG Ý/g)?.length, x.match(/ss:StyleID="no_bill"><Data ss:Type="String">THIẾU ẢNH PHIẾU/g)?.length]).toEqual([2, 2, 2]);
    expect(x.match(/<Row>/g)?.length).toBe(3 * 2 + 3 + 1 + 2);
  });
});
