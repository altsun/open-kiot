// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — E2E form đề nghị điều chuyển: mất trả lời của máy chủ, nhập Excel. Tách từ de-nghi-chuyen.e2e.ts.
import { expect, test } from '@playwright/test';
import { xlsxOf } from '../test/xlsx-mau';
import { query } from './csdl';
import { dem, dong, form, luu, man, ngay, noi, nut, seed, sl, tao, tim, vn } from './de-nghi-mau';
import { file } from './kho-mau';
import { dialog, vaoChiNhanh } from './mau';

test.describe.configure({ mode: 'serial' });
test.beforeAll(({ request }) => seed(request));

test('máy chủ đã ghi mà mất trả lời: khoá sửa, đóng hộp, tải lại trang rồi mở lại vẫn đúng đề nghị đó; gửi lại chỉ có một đề nghị', async ({ page }) => {
  const truoc = await dem();
  let mat = 0;
  await man(page);
  await page.route('**/api/v1/kiot/de-nghi-chuyen', async (r) => { if (r.request().method() !== 'POST' || mat > 0) return r.continue(); mat = (await r.fetch()).status(); await r.abort('connectionreset'); });
  await tao(page);
  await noi(page).fill('CNZ');
  await tim(page).fill('0DNA2');
  await expect(sl(page, '0DNA2', 1)).toHaveValue('1');
  await sl(page, '0DNA2', 1).fill('2,5');
  await nut(page, 'Tạo đề nghị điều chuyển').click();
  await expect(nut(page, 'Gửi lại')).toBeVisible();
  expect(mat).toBe(201);
  await expect(sl(page, '0DNA2', 1)).toBeDisabled();
  await nut(page, 'Huỷ (Esc)').click();
  await expect(dialog(page)).toHaveCount(0); // đã gửi rồi: không hỏi bỏ
  await page.reload();
  await vaoChiNhanh(page, 'CNG', page.getByRole('combobox', { name: 'Chi nhánh', exact: true }));
  await tao(page);
  await expect(sl(page, '0DNA2', 1)).toHaveValue('2,5');
  await expect(sl(page, '0DNA2', 1)).toBeDisabled();
  await expect(noi(page)).toHaveValue('CNZ');
  await nut(page, 'Gửi lại').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã tạo đề nghị' })).toBeVisible();
  expect(await dem()).toBe(truoc + 1);
  await tao(page);
  await expect(dong(page)).toHaveText(['Chưa có sản phẩm. Tìm sản phẩm ở ô phía trên để thêm.']); // gửi xong thì hộp mới trống
});

test('nhập Excel: tệp mẫu; xem trước, chặn dòng lỗi; mã lạ và vượt tồn thì không thêm gì; gộp dòng trùng hoặc giữ riêng', async ({ page }) => {
  await man(page);
  await tao(page);
  await noi(page).fill('CNZ');
  await tim(page).fill('0DNA1');
  await expect(sl(page, '0DNA1', 1)).toHaveValue('1');
  await nut(page, 'Nhập Excel').click();
  const hop = page.getByRole('dialog', { name: 'Nhập sản phẩm từ Excel' }), them = hop.getByRole('button', { name: 'Đồng ý nhập' });
  const mau = await file(page, 'Tải mẫu nhập liệu', hop);
  expect(mau.name).toBe('mau-nhap-lieu-phieu-dieu-chuyen.xls');
  expect(mau.rows[0]).toEqual(['Mã hàng', 'Tên hàng', 'Số lượng', 'Đơn vị', 'Ghi chú', 'Số lô', 'Hạn dùng']);
  await expect(them).toBeDisabled();
  const nap = (rows: (string | number)[][], name = 'dc.xlsx') => hop.getByLabel('Chọn tệp Excel').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(xlsxOf(rows)) });
  await nap([['Tên hàng', 'Số lượng'], ['x', 1]]);
  await expect(hop.getByRole('alert')).toHaveText('Tệp phải có hai cột Mã hàng và Số lượng ở dòng đầu.');
  await nap([['Mã hàng', 'Số lượng'], ['0DNA1', 1], ['', 2], ['0DNA2', 0]]);
  await expect(hop.getByRole('alert')).toHaveText('Có 2/3 dòng lỗi. Sửa tệp rồi đọc lại.');
  await expect(hop.locator('tbody tr').locator('td:last-child')).toHaveText(['Sẵn sàng nhập', 'Thiếu mã hàng', 'Số lượng phải là số lớn hơn 0']);
  await expect(them).toBeDisabled();
  await nap([['Mã hàng', 'Số lượng'], ['0DNA1', 30], ['KHONGCO', 2]]);
  await them.click();
  await expect(hop.getByRole('alert').locator('p')).toHaveText(['Dòng 3: không tìm được một sản phẩm khớp chính xác mã KHONGCO.', '0DNA1: yêu cầu 31, tồn 30.']);
  await nap([['Mã hàng', 'Số lượng', 'Ghi chú', 'Số lô'], ['0dna1', 2, 'a', ''], ['0DNA1', 3, 'b', ''], ['0DNA2', 1.5, '', ''], ['0DNA1', 4, 'c', 'XA']]);
  await expect(hop.getByRole('status')).toHaveText('Đã đọc 4 dòng. Bấm Đồng ý nhập để đối chiếu tồn kho.');
  await hop.getByLabel('Giữ riêng dòng trùng mã hàng').uncheck();
  await them.click();
  await expect(form(page).getByRole('status')).toHaveText('Đã nhập 3 dòng từ Excel.');
  await expect(dong(page).locator('td:nth-child(2)')).toHaveText(['0DNA1', '0DNA1', '0DNA2', '0DNA1']);
  expect(await Promise.all([1, 2, 3, 4].map((n) => sl(page, n === 3 ? '0DNA2' : '0DNA1', n).inputValue()))).toEqual(['1', '5', '1,5', '4']);
  await expect(form(page).getByLabel('Ghi chú 0DNA1 dòng 2')).toHaveValue('a; b');
  await expect(page.getByTestId('dn-lot').nth(3)).toHaveText(`XA · HSD ${vn(300)}`);
  await nut(page, 'Nhập Excel').click();
  await hop.getByLabel('Giữ riêng dòng trùng mã hàng').check();
  await hop.getByLabel('Chọn tệp Excel').setInputFiles({ name: 'dc.csv', mimeType: 'text/csv', buffer: Buffer.from('sku;sl\n0DNA1;1\n0DNA1;2') });
  await them.click();
  await expect(dong(page)).toHaveCount(6);
  await nut(page, 'Tạo đề nghị điều chuyển').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã tạo đề nghị' })).toBeVisible();
  const [r] = await query(`SELECT request_no AS no FROM kiot_de_nghi_chuyen WHERE from_branch = 'CNG' ORDER BY id DESC LIMIT 1`);
  expect((await luu(String(r!.no)))!.dong).toEqual([['0DNA1', 1, '', '', null], ['0DNA1', 1, '', '', null], ['0DNA1', 2, '', '', null], ['0DNA1', 4, 'c', 'XA', ngay(300)], ['0DNA1', 5, 'a; b', '', null], ['0DNA2', 1.5, '', '', null]]);
});
