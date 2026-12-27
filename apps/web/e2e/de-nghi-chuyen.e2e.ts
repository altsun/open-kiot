// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:34 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — E2E form lập và sửa đề nghị điều chuyển trên API + PostgreSQL thật: chọn chi nhánh, khách, hàng, lô, chặn lưu, mất trả lời, sửa, nhập Excel.
import { expect, test, type Page } from '@playwright/test';
import { xlsxOf } from '../test/xlsx-mau';
import { query } from './csdl';
import { file, TODAY } from './kho-mau';
import { client, dialog, KHACH, open, vaoChiNhanh } from './mau';

const ngay = (n: number) => { const d = new Date(`${TODAY}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const vn = (n: number) => ngay(n).split('-').reverse().join('/');
const id: Record<string, string> = {};
const form = (p: Page) => dialog(p).first(), nut = (p: Page, name: string) => form(p).getByRole('button', { name, exact: true });
const dong = (p: Page) => form(p).getByRole('table', { name: 'Dòng hàng của phiếu' }).locator('tbody tr');
const sl = (p: Page, sku: string, n: number) => form(p).getByLabel(`Số lượng ${sku} dòng ${n}`);
const tim = (p: Page) => form(p).getByPlaceholder('Nhập mã hàng hoặc tên sản phẩm…'), noi = (p: Page) => form(p).getByRole('combobox', { name: 'Gửi tới chi nhánh *' });
const luu = async (no: string) => (await query(`SELECT d.version::int AS v, d.to_branch, d.status, d.note, d.partner_code AS kh, (SELECT json_agg(json_build_array(l.sku, l.qty_base::float, l.note, l.lot_no, to_char(l.exp_date, 'YYYY-MM-DD')) ORDER BY l.sku, l.qty_base) FROM kiot_de_nghi_chuyen_dong l WHERE l.request_id = d.id) AS dong FROM kiot_de_nghi_chuyen d WHERE d.request_no = $1`, [no]))[0];
const dem = async () => (await query(`SELECT count(*)::int AS n FROM kiot_de_nghi_chuyen WHERE from_branch = 'CNG'`))[0]!.n;
async function man(page: Page, email = 'lan@vi-du.test') {
  await open(page, 'DNA', email);
  await page.getByRole('link', { name: 'Phiếu chuyển kho' }).click();
  await vaoChiNhanh(page, 'CNG', page.getByRole('combobox', { name: 'Chi nhánh', exact: true }));
}
const tao = (p: Page) => p.getByRole('button', { name: 'Tạo đề nghị', exact: true }).click();

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => {
  const post = await client(request);
  for (const [sku, name] of [['0DNA1', 'Dầu tắm gội'], ['0DNA2', 'Kem hăm'], ['0DNA3', 'Tăm bông'], ['0DNA10', 'Dầu tắm gội túi']] as const) {
    const d = await post('/api/v1/catalog/item', { code: sku, name, uom: 'Chai' }); id[sku] = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/gia', { item_id: id[sku], unit: 'Chai', kho: '', gia: '50000' });
  }
  await post(`/api/v1/catalog/item/${id['0DNA1']}/units`, { item_id: id['0DNA1'], unit: 'Thùng', ratio: 12 });
  await post('/api/v1/kiot/gia', { item_id: id['0DNA1'], unit: 'Thùng', kho: '', gia: '580000' });
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KG', lines: [
    { item_id: id['0DNA1'], counted: '30', lots: [{ lot_no: 'XA', exp_date: ngay(300), qty: '20' }, { lot_no: 'GAN', exp_date: ngay(30), qty: '10' }] },
    { item_id: id['0DNA2'], counted: '4.5' }, { item_id: id['0DNA10'], counted: '2' }] });
});

test('lập đề nghị: gõ tìm chi nhánh, khách, hàng; số lượng không quá tồn, đổi ĐVT, chọn lô; chặn lưu đúng câu; xem lại có số lô và hạn dùng', async ({ page }) => {
  await man(page);
  await tao(page);
  await expect(form(page).getByLabel('Chi nhánh gửi (nguồn)')).toHaveValue('CNG - KG');
  await expect(form(page).getByLabel('Nhân viên')).toHaveValue('Lan');
  for (const x of ['Chi nhánh gửi (nguồn)', 'Nhân viên']) await expect(form(page).getByLabel(x)).toHaveAttribute('readonly', '');
  await nut(page, 'Tạo đề nghị điều chuyển').click();
  await expect(form(page).getByRole('alert')).toHaveText('Chọn chi nhánh nhận.');
  await noi(page).fill('cn khong co');
  await expect(form(page).getByRole('alert')).toHaveText('Chi nhánh không hợp lệ, chọn lại từ gợi ý.');
  await expect(page.getByTestId('dn-picked')).toHaveText('Chưa khớp chi nhánh, chọn từ gợi ý.');
  await expect(form(page).getByText('Không có chi nhánh khớp.')).toBeVisible();
  await noi(page).press('Escape'); // chỉ đóng gợi ý
  await expect(form(page).getByRole('listbox')).toHaveCount(0);
  await noi(page).fill('kz');
  await expect(form(page).getByRole('listbox', { name: 'Danh sách chi nhánh nhận' }).getByRole('option')).toHaveText(['CNZ - KZ']);
  await noi(page).press('Enter');
  await expect(page.getByTestId('dn-picked')).toHaveText('Đã chọn: CNZ - KZ');
  await expect(form(page).getByRole('alert')).toHaveText('Thêm ít nhất một dòng hàng có số lượng.');

  const kh = form(page).getByLabel('Khách hàng');
  await kh.fill('h');
  await page.waitForTimeout(500);
  await expect(form(page).getByRole('listbox', { name: 'Kết quả tìm khách' })).toHaveCount(0); // từ 2 ký tự mới tìm
  await kh.fill(KHACH.phone);
  await form(page).getByRole('option', { name: new RegExp(KHACH.code) }).click();
  await expect(form(page).getByText(`Đang chọn: ${KHACH.code} — ${KHACH.name}`)).toBeVisible();
  await expect(form(page).getByLabel('Lý do xuất')).toHaveValue('XCKho');
  await form(page).getByLabel('Ghi chú phiếu').fill('chuyển giúp');

  await tim(page).fill('dầu tắm');
  const goi = form(page).getByRole('listbox', { name: 'Kết quả tìm mã hàng' }).getByRole('option');
  await expect(goi).toHaveCount(2);
  await expect(goi.first()).toContainText('0DNA1 · Chai · 50.000 · Tồn: 30'); // tồn nhiều đứng trước
  await tim(page).fill('tăm bông');
  await expect(goi.first().locator('[data-neg]')).toHaveText('0');
  await goi.first().click();
  await expect(form(page).getByText('0DNA3 đã hết tồn, không thể điều chuyển.')).toBeVisible();
  await expect(dong(page)).toHaveText(['Chưa có sản phẩm. Tìm sản phẩm ở ô phía trên để thêm.']);
  await tim(page).fill('0dna1'); // đúng một mã trùng hẳn: tự thêm, dù 0DNA10 cũng chứa chữ này
  await expect(sl(page, '0DNA1', 1)).toHaveValue('1');
  await expect(tim(page)).toHaveValue('');
  await page.waitForTimeout(600);
  await expect(dong(page)).toHaveCount(1);
  await expect(dong(page).first().locator('td').nth(5)).toHaveText('30');
  await expect(page.getByTestId('dn-lot').first()).toHaveText(`Tự động — GAN · HSD ${vn(30)}`);
  await sl(page, '0DNA1', 1).fill('31');
  await expect(sl(page, '0DNA1', 1)).toHaveValue('30');
  await expect(form(page).getByText('0DNA1: tồn chỉ đủ 30 Chai, đã kéo số lượng về mức này.')).toBeVisible();
  await form(page).getByLabel('ĐVT 0DNA1 dòng 1').selectOption('Thùng');
  await expect(sl(page, '0DNA1', 1)).toHaveValue('2');
  await expect(dong(page).first().locator('td').nth(5)).toHaveText('2');
  await expect(dong(page).first().locator('td').nth(7)).toHaveText('1.160.000');
  await sl(page, '0DNA1', 1).fill('1');

  await tim(page).fill('0DNA1');
  await tim(page).press('Enter');
  await expect(sl(page, '0DNA1', 2)).toHaveValue('1');
  await form(page).getByLabel('Cho phép trùng mã hàng').uncheck();
  await tim(page).fill('0DNA1');
  await expect(sl(page, '0DNA1', 1)).toHaveValue('2'); // cộng 1 Thùng vào dòng đầu
  await expect(dong(page)).toHaveCount(2);
  await sl(page, '0DNA1', 1).fill('1');
  await sl(page, '0DNA1', 2).fill('3');
  await form(page).getByLabel('Ghi chú 0DNA1 dòng 2').fill('lấy lô xa');
  await dong(page).nth(1).getByRole('button', { name: 'Chọn lô 0DNA1' }).click();
  const lo = page.getByRole('dialog', { name: 'Chọn lô: 0DNA1 Dầu tắm gội' });
  await expect(lo.locator('tbody tr').locator('td:nth-child(-n+3)')).toHaveText(['GAN (hạn gần nhất)', vn(30), '10', 'XA', vn(300), '20']);
  await lo.locator('tbody tr').nth(1).getByRole('button', { name: 'Chọn' }).click();
  await expect(page.getByTestId('dn-lot')).toHaveText([`Tự động — GAN · HSD ${vn(30)}`, `XA · HSD ${vn(300)}`]);
  await dong(page).nth(1).getByRole('button', { name: 'Bỏ chọn lô 0DNA1' }).click();
  await expect(page.getByTestId('dn-lot').nth(1)).toContainText('Tự động');
  await dong(page).nth(1).getByRole('button', { name: 'Chọn lô 0DNA1' }).click();
  await lo.locator('tbody tr').nth(1).getByRole('button', { name: 'Chọn' }).click();
  await tim(page).fill('0DNA2');
  await expect(sl(page, '0DNA2', 3)).toHaveValue('1');
  await expect(dong(page).nth(2).getByRole('button', { name: 'Chọn lô 0DNA2' })).toBeDisabled();
  await sl(page, '0DNA2', 3).fill('x');
  await expect(form(page).getByRole('alert')).toHaveText('0DNA2: số lượng không đọc được.');
  await dong(page).nth(2).getByRole('button', { name: 'Xoá 0DNA2 dòng 3' }).click();
  await expect(form(page).getByRole('alert')).toHaveCount(0);
  await nut(page, 'Tạo đề nghị điều chuyển').click();
  await expect(dialog(page)).toHaveCount(0);

  const [r] = await query(`SELECT request_no AS no FROM kiot_de_nghi_chuyen WHERE from_branch = 'CNG'`), no = String(r!.no);
  await expect(page.getByRole('status').filter({ hasText: 'Đã tạo' })).toHaveText(`Đã tạo đề nghị ${no}.`);
  expect(await luu(no)).toEqual({ v: 1, to_branch: 'CNZ', status: 'pending', note: 'chuyển giúp', kh: KHACH.code, dong: [['0DNA1', 3, 'lấy lô xa', 'XA', ngay(300)], ['0DNA1', 12, '', '', null]] });
  await page.locator('tr').filter({ hasText: no }).click();
  const xem = page.getByRole('region', { name: 'Đề nghị điều chuyển' });
  await expect(xem.locator('th')).toHaveText(['Mã hàng', 'Tên hàng', 'ĐVT', 'Số lượng', 'Ghi chú dòng', 'Số lô', 'Hạn dùng']);
  await expect(xem.locator('tbody tr').nth(0).locator('td')).toHaveText(['0DNA1', 'Dầu tắm gội', 'Chai', '12', '', 'Tự động', '']);
  await expect(xem.locator('tbody tr').nth(1).locator('td')).toHaveText(['0DNA1', 'Dầu tắm gội', 'Chai', '3', 'lấy lô xa', 'XA', vn(300)]);
});

test('sửa đề nghị: nút chỉ có khi còn sửa được; đổi nơi nhận, số lượng, lô; chưa lưu mà đóng thì hỏi; người khác sửa trước thì không ghi đè', async ({ page, request }) => {
  const lan = await client(request, 'lan@vi-du.test'), x = await lan('/api/v1/kiot/de-nghi-chuyen', { chi_nhanh: 'CNG', to_chi_nhanh: 'CNZ', note: 'gốc', lines: [{ line_key: 'a', item_id: id['0DNA1'], qty: '5', lot_no: 'XA' }] });
  const no = String(x.request_no), hang = page.locator('tr').filter({ hasText: no }), sua = page.getByRole('button', { name: `Sửa đề nghị ${no}`, exact: true });
  await man(page);
  await sua.click();
  await expect(form(page)).toHaveAttribute('aria-label', `Sửa phiếu đề nghị điều chuyển ${no}`);
  await expect(noi(page)).toHaveValue('CNZ - KZ');
  await expect(sl(page, '0DNA1', 1)).toHaveValue('5');
  await expect(page.getByTestId('dn-lot')).toHaveText(`XA · HSD ${vn(300)}`);
  await nut(page, 'Huỷ (Esc)').click(); // chưa đổi gì thì đóng luôn
  await expect(dialog(page)).toHaveCount(0);
  await hang.click();
  await form(page).getByRole('button', { name: 'Sửa', exact: true }).click();
  await sl(page, '0DNA1', 1).fill('7');
  await nut(page, 'Huỷ (Esc)').click();
  const hoi = page.getByRole('alertdialog');
  await expect(hoi).toContainText('Đóng hộp là mất phần đang soạn.');
  await hoi.getByRole('button', { name: 'Huỷ', exact: true }).click();
  await expect(sl(page, '0DNA1', 1)).toHaveValue('7');
  let hoiTai = 0;
  page.once('dialog', (d) => { hoiTai++; expect(d.type()).toBe('beforeunload'); void d.dismiss(); });
  await page.evaluate(() => location.reload()).catch(() => { /* nuot-loi: trình duyệt huỷ lượt tải lại vì người dùng chọn ở lại */ });
  await expect.poll(() => hoiTai).toBe(1);
  await expect(sl(page, '0DNA1', 1)).toHaveValue('7');
  await page.getByRole('button', { name: 'Bỏ chọn lô 0DNA1' }).click();
  await noi(page).fill('CNH');
  await expect(page.getByTestId('dn-picked')).toHaveText('Đã chọn: CNH - KH'); // gõ đúng mã là khớp
  await nut(page, 'Lưu thay đổi').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu' })).toHaveText(`Đã lưu đề nghị ${no}.`);
  expect(await luu(no)).toEqual({ v: 2, to_branch: 'CNH', status: 'pending', note: 'gốc', kh: '', dong: [['0DNA1', 7, '', '', null]] });

  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await sua.click();
  await expect(sl(page, '0DNA1', 1)).toHaveValue('7');
  await lan('/api/v1/kiot/de-nghi-chuyen/sua', { request_ref: x.request_ref, version: 2, to_chi_nhanh: 'CNH', note: 'máy khác', lines: [{ line_key: 'a', item_id: id['0DNA1'], qty: '1' }] });
  await sl(page, '0DNA1', 1).fill('9');
  await nut(page, 'Lưu thay đổi').click();
  await expect(form(page).getByRole('alert')).toBeVisible();
  expect(await luu(no)).toMatchObject({ v: 3, note: 'máy khác' });
  await nut(page, 'Huỷ (Esc)').click();
  await hoi.getByRole('button', { name: 'Bỏ và đóng' }).click();

  const boss = await client(request);
  await boss('/api/v1/kiot/de-nghi-chuyen/tu-choi', { request_ref: x.request_ref, reason: 'không cần nữa' });
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(hang).toContainText('Từ chối');
  await expect(sua).toHaveCount(0);
  await hang.click();
  await expect(form(page).getByRole('region', { name: 'Đề nghị điều chuyển' })).toBeVisible();
  await expect(form(page).getByRole('button', { name: 'Sửa', exact: true })).toHaveCount(0);
});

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
