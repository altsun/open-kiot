// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:15 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — E2E nhóm màn Báo cáo trên API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { baoCao, chan, gieo, khoang, NGAY, vn, type Phieu } from './bao-cao-mau';
import { btn, cells, file, line } from './kho-mau';
import { query } from './csdl';
import { dialog } from './mau';

let p: Phieu;
const D1 = NGAY(1), D0 = NGAY(0);
const cot = (page: Page) => page.locator('.st-table thead tr').first().locator('th');
const goi = (page: Page) => { const x: URL[] = []; page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/v1/kiot/bao-cao/')) x.push(u); }); return x; };
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => { p = await gieo(request); });

test('menu chia cột Kho, Bán hàng, Khách hàng, Thuế; báo cáo bán hàng mặc định hôm nay với đủ cột; đổi loại; tìm trên cả khoảng khi bấm Enter; bấm dòng mở đơn, quay lại còn nguyên ô lọc', async ({ page }) => {
  await baoCao(page);
  const menu = page.getByRole('navigation', { name: 'Các báo cáo' });
  for (const [c, muc] of [['Kho', ['Báo cáo tồn kho', 'Sổ kho theo mặt hàng', 'Thẻ kho chi tiết', 'Phiếu chuyển kho']], ['Bán hàng', ['Báo cáo bán hàng', 'Tổng hợp bán hàng', 'Báo cáo thu tiền bán hàng', 'Bán hàng theo danh mục', 'Doanh số theo ngày', 'Chính sách bán hàng']], ['Khách hàng', ['Sổ chăm sóc khách hàng', 'Khách hàng']], ['Thuế', ['Gửi thuế']]] as const) await expect(menu.getByRole('group', { name: c, exact: true }).getByRole('link')).toHaveText([...muc]);
  await expect(page.getByRole('combobox', { name: 'Chi nhánh' })).toHaveValue('CNBC');
  await expect(page.getByLabel('Từ ngày')).toHaveValue(vn(D0));
  const COT = ['STT', 'Mã hàng', 'Tên hàng', 'Nhóm', 'Ngày', 'Phiếu', 'SL', 'ĐVT', 'Đơn giá', 'Chiết khấu', 'Thành tiền', 'Doanh thu', 'Nhân viên', 'Mã NV', 'Khách hàng', 'Điện thoại', 'Thanh toán', 'Số lô', 'Hạn dùng', 'Kênh', 'Ghi chú'];
  await expect(cot(page)).toHaveText(COT);
  await expect(line(page)).toHaveCount(3);
  const c = await cells(page, '0BC2');
  expect([c.slice(0, 4), c.slice(5, 13), c.slice(14, 17)]).toEqual([['1', '0BC2', 'Mũ vải', 'Đồ vải / Mũ nón'], [p.s2, '3', 'Cái', '50.000', '0', '150.000', '150.000', 'Quản lý'], ['Chị Bưởi', '0955000077', 'Tiền mặt, Ghi nợ']]);
  await expect(chan(page).nth(1)).toHaveText('3 dòng');
  await expect(chan(page).nth(10)).toHaveText('162.000');

  await khoang(page, D1, D0);
  await expect(line(page)).toHaveCount(4);
  await page.getByLabel('Loại báo cáo').selectOption('Trả hàng');
  await expect(line(page)).toHaveCount(1);
  await expect(line(page)).toContainText(p.tra);
  await expect(line(page).locator('[data-neg]')).toHaveText(['-90.000']);
  await page.getByLabel('Loại báo cáo').selectOption('Tất cả');
  await expect(cot(page)).toHaveText([...COT.slice(0, 6), 'Trả lại', ...COT.slice(6)]);
  await expect(line(page)).toHaveCount(5);
  await expect(line(page, p.tra).locator('td').nth(6)).toHaveText('Có');
  await expect(chan(page).nth(12)).toHaveText('252.000');

  const x = goi(page), tim = page.getByRole('searchbox', { name: 'Tìm trong báo cáo' });
  await tim.fill('chị bưởi');
  await page.waitForTimeout(400);
  expect(x).toHaveLength(0);
  await tim.press('Enter');
  await expect(line(page)).toHaveCount(3);
  expect(x.map((u) => u.searchParams.get('q'))).toEqual(['chị bưởi']);
  await tim.fill(p.s1);
  await btn(page, 'Tìm').click();
  await expect(line(page)).toHaveCount(1);
  await line(page).click();
  await expect(dialog(page)).toContainText('Chị Bưởi');
  await expect(page).toHaveURL(/don-hang/);
  await page.goBack();
  await expect(line(page)).toHaveCount(1);
  await expect(page.getByLabel('Loại báo cáo')).toHaveValue('all');
  await expect(tim).toHaveValue(p.s1);
  await tim.fill('không có phiếu này');
  await tim.press('Enter');
  await expect(page.locator('.st-table tbody')).toContainText('Không có dữ liệu.');
});

test('khoảng ngày sai thì báo ngay và không gọi máy chủ: thiếu ngày, đến trước từ, quá 92 ngày', async ({ page }) => {
  await baoCao(page);
  const x = goi(page), bao = page.getByRole('alert');
  await khoang(page, NGAY(92), D0);
  await expect(bao).toHaveText('Khoảng ngày tối đa 92 ngày (đang chọn 93 ngày). Thu hẹp khoảng ngày để xem báo cáo.');
  await khoang(page, D0, D1);
  await expect(bao).toHaveText('Đến ngày phải từ Từ ngày trở đi.');
  await page.goto('/#/bao-cao/phieu?tu=&den=' + D0);
  await expect(bao).toHaveText('Chọn đủ Từ ngày và Đến ngày.');
  await expect(btn(page, 'Làm mới')).toBeDisabled();
  expect(x.filter((u) => u.searchParams.get('from') !== D0 || u.searchParams.get('to') !== D0).map(String)).toEqual([]);
  await page.goto(`/#/bao-cao/dong?tu=${NGAY(91)}&den=${D0}`);
  await expect(line(page)).toHaveCount(4);
});

test('lọc cột trên trang đang xem, chân bảng cộng phần khớp; chuyển trang; Excel tải đủ mọi trang và theo ô lọc cột; quá 20.000 dòng, không có dòng, mất mạng thì báo', async ({ page }) => {
  // máy chủ thật, chỉ hạ số dòng mỗi trang xuống 2
  await page.route('**/api/v1/kiot/bao-cao/dong-ban*', (r) => r.continue({ url: `${r.request().url()}&page_size=2` }));
  await baoCao(page);
  await page.goto(`/#/bao-cao/dong?tu=${D1}&den=${D0}&loai=all`);
  const trang = page.getByRole('navigation', { name: 'Phân trang' });
  await expect(trang).toContainText('Dòng 1–2 / 5');
  await expect(btn(page, 'Trang trước')).toBeDisabled();
  await expect(chan(page).nth(12)).toHaveText('252.000'); // tổng cả khoảng, không phải của trang
  await page.getByLabel('Lọc Đơn giá').fill('100.000');
  await expect(line(page)).toHaveCount(1);
  await expect(chan(page).nth(1)).toHaveText('1 dòng khớp lọc cột (trang này)');
  await expect(chan(page).nth(12)).toHaveText('180.000');
  await page.getByLabel('Lọc Đơn giá').fill('777');
  await expect(page.locator('.st-table tbody')).toContainText('Không có dòng khớp bộ lọc cột.');
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('status')).toHaveText('Không có dòng nào để xuất.');
  await page.getByLabel('Lọc Đơn giá').fill('');
  await btn(page, 'Trang sau').click();
  await expect(trang).toContainText('Dòng 3–4 / 5');
  await btn(page, 'Trang sau').click();
  await expect(trang).toContainText('Dòng 5–5 / 5');
  await expect(trang).toContainText('Trang 3 / 3');
  await expect(line(page).locator('td').first()).toHaveText('5');
  await expect(btn(page, 'Trang sau')).toBeDisabled();

  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows.length, x.rows[0]!.length]).toEqual([`bao-cao-ban-hang-${D1}-${D0}.xls`, 7, 22]);
  expect(x.rows.slice(1, 6).map((r) => r[1])).toEqual(['0BC1', '0BC2', '0BC3', '0BC1', '0BC1']);
  expect([x.rows[6]![1], x.rows[6]![12]]).toEqual(['Tổng 5 dòng', '252000']);
  await page.getByLabel('Lọc Tên hàng').fill('ao len');
  const loc = await file(page, 'Xuất Excel');
  expect([loc.rows.length, loc.rows[4]![1], loc.rows[4]![12]]).toEqual([5, 'Tổng 3 dòng', '90000']);

  await page.route('**/api/v1/kiot/bao-cao/dong-ban*', async (r) => { const j = await (await r.fetch()).json(); j.data.total = 20_001; await r.fulfill({ json: j }); });
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('alert')).toHaveText('Khoảng lọc có 20.001 dòng, Xuất Excel tối đa 20.000 dòng. Thu hẹp khoảng ngày rồi xuất lại.');
  await page.route('**/api/v1/kiot/bao-cao/dong-ban*', (r) => r.abort('connectionreset'));
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('alert')).toHaveText('Không tải được số liệu để xuất Excel. Thử lại.');
});

test('tổng hợp bán hàng: một dòng một phiếu, đủ cột; lọc loại và tìm; Excel; bấm dòng xem đơn', async ({ page }) => {
  await baoCao(page, 'Tổng hợp bán hàng');
  await expect(cot(page)).toHaveText(['STT', 'Phiếu bán hàng', 'Ngày', 'Lý do', 'Trả lại', 'Shop bán gốc', 'Thêm quà thủ công', 'Khách hàng', 'Điện thoại', 'Nhân viên', 'Mã NV', 'Thanh toán', 'Tổng tiền', 'Doanh thu', 'Đã trả', 'Còn nợ', 'Kênh', 'Ghi chú']);
  await expect(line(page)).toHaveCount(2);
  const c = await cells(page, p.s2), q = await cells(page, p.s3);
  expect([c[3], c[6], c[7], c.slice(11, 16), q[6], q[17]]).toEqual(['XBA', '', 'Chị Bưởi', ['Tiền mặt, Ghi nợ', '150.000', '150.000', '80.000', '70.000'], 'Có', 'giao chiều']);
  await page.getByLabel('Loại báo cáo').selectOption('Tất cả');
  await expect(line(page)).toHaveCount(3);
  const t = await cells(page, p.tra);
  expect([t.slice(3, 6), t.slice(12, 16)]).toEqual([['NTH1', 'Có', 'CNBC'], ['90.000', '-90.000', '90.000', '0']]);
  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows.length, x.rows[4]!.slice(13, 16)]).toEqual([`tong-hop-ban-hang-${D0}-${D0}.xls`, 5, ['72000', '182000', '70000']]);
  await page.getByRole('searchbox', { name: 'Tìm trong báo cáo' }).fill('0955000077');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveCount(2);
  await line(page, p.s2).click();
  await expect(dialog(page)).toContainText('Mũ vải');
});

test('thu tiền bán hàng: tiền thu lúc bán và thu nợ, tổng từng hình thức, bấm để lọc; Excel; bấm dòng xem đơn', async ({ page }) => {
  await query("INSERT INTO kiot_tai_khoan_thu (tenant_id, chi_nhanh, hinh_thuc, tai_khoan) VALUES (9001, 'CNBC', 'CK', 'VCB 0011')"); // L4-NH
  await baoCao(page, 'Báo cáo thu tiền bán hàng');
  await expect(cot(page)).toHaveText(['STT', 'Số phiếu thu tiền', 'Ngày thu tiền', 'Số phiếu bán hàng', 'Ngày phiếu bán hàng', 'Tổng tiền', 'Số tiền đã thanh toán', 'Mã khách hàng', 'Tên khách hàng', 'Chi nhánh', 'Ngân hàng', 'Hình thức TT', 'Mã CN phiếu bán', 'Lý do thu', 'Ghi chú phiếu thu', 'Loại phiếu', 'User tạo PTT']);
  const ht = page.getByRole('group', { name: 'Tổng theo hình thức' });
  await expect(ht.getByRole('button')).toHaveText(['Mọi hình thức', 'Tiền mặt: 50.000', 'Chuyển khoản: 42.000']);
  const c = await cells(page, p.no);
  expect([c[3], c[5], c[6], c.slice(8)]).toEqual([p.s2, '30.000', '30.000', ['Chị Bưởi', 'CNBC', 'VCB 0011', 'Chuyển khoản', 'CNBC', 'TTBHK', 'trả bớt', 'Thu nợ', 'Quản lý']]);
  await ht.getByRole('button', { name: 'Chuyển khoản' }).click();
  await expect(line(page)).toHaveCount(2);
  await expect(chan(page).nth(5)).toHaveText('42.000');
  await expect(ht.getByRole('button')).toHaveText(['Mọi hình thức', 'Tiền mặt: 50.000', 'Chuyển khoản: 42.000']);
  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows.slice(1).map((r) => [r[1], r[5]])]).toEqual([`bao-cao-thu-tien-ban-hang-${D0}-${D0}.xls`, [['FT-BC-1', '12000'], [p.no, '30000'], ['Tổng 2 lần thu', '42000']]]);
  await line(page, 'FT-BC-1').click();
  await expect(dialog(page)).toContainText('Kẹo dừa');
});
