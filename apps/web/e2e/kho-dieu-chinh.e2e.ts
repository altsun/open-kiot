// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:52 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — E2E phiếu xuất điều chỉnh trên API + PostgreSQL thật: lập, vượt tồn, mất trả lời, lọc cột, chia trang, Excel, huỷ.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { btn, file, kho, line, TODAY, VN } from './kho-mau';
import { client, dialog } from './mau';

const id: Record<string, string> = {}, TAB = 'Xuất điều chỉnh';
const vao = (p: Page, email?: string) => kho(p, TAB, 'XDCA', 'CNZ', email);
const ton = async (sku: string) => Number((await query("SELECT qty_base FROM kiot_stock_balance WHERE tenant_id = 9001 AND kho = 'KZ' AND item_id = $1", [id[sku]]))[0]!.qty_base);
const so = async () => (await query("SELECT count(*)::int AS n FROM kiot_xuat_dc WHERE tenant_id = 9001 AND chi_nhanh = 'CNZ'"))[0]!.n;
const lap = async (post: Awaited<ReturnType<typeof client>>, reason_code: string, sku: string, qty: string) => (await post('/api/v1/kiot/xuat-dieu-chinh', { chi_nhanh: 'CNZ', reason_code, lines: [{ line_key: 'a', item_id: id[sku], qty }] })) as { issue_no?: string };
async function them(p: Page, chu: string) {
  const o = dialog(p).getByRole('combobox', { name: 'Tìm mã hàng' });
  await o.fill(chu);
  await o.press('Enter');
  await expect(o).toHaveValue('');
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => {
  const post = await client(request);
  for (const [sku, name, uom] of [['0XDC1', 'Nước rửa tay', 'Chai'], ['0XDC2', 'Túi giấy', 'Cái']] as const) {
    const d = await post('/api/v1/catalog/item', { code: sku, name, uom });
    id[sku] = String(d.item_id ?? d.id);
  }
  await post(`/api/v1/catalog/item/${id['0XDC1']}/units`, { item_id: id['0XDC1'], unit: 'Thùng', ratio: 12 });
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KZ', lines: [{ item_id: id['0XDC1'], counted: '100' }, { item_id: id['0XDC2'], counted: '500' }] });
});

test('lập phiếu: chưa có phiếu thì nói rõ; lý do mặc định, thêm lại cùng mã cộng 1, đổi ĐVT thì tồn đổi theo, xoá dòng; chặn khi không có số lượng; vượt tồn báo đúng mã rồi sửa lập được', async ({ page }) => {
  await vao(page);
  await expect(page.locator('.st-table tbody')).toContainText('Chưa có phiếu xuất điều chỉnh.');
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('status')).toHaveText('Không có phiếu nào để xuất.');
  await btn(page, 'Tạo phiếu mới').click();
  const h = dialog(page), luu = h.getByRole('button', { name: 'Tạo phiếu, trừ tồn ngay' });
  await expect(h.getByLabel('Mã phiếu')).toHaveValue('Tự cấp khi lưu');
  await expect(h.getByLabel('Mã phiếu')).toHaveAttribute('readonly', '');
  await expect(h.getByLabel('Lý do xuất')).toHaveValue('XSD1');
  await luu.click();
  await expect(h).toContainText('Thêm ít nhất một sản phẩm có số lượng lớn hơn 0.');
  await them(page, '0xdc1');
  await them(page, 'Rửa tay');
  await them(page, '0XDC2');
  const sl = h.getByLabel('Số lượng 0XDC1'), d1 = h.locator('tbody tr').filter({ hasText: '0XDC1' });
  await expect(sl).toHaveValue('2');
  await expect(d1.locator('td').nth(5)).toHaveText('100');
  await h.getByLabel('ĐVT 0XDC1').selectOption('Thùng');
  await expect(d1.locator('td').nth(5)).toHaveText('8');
  await h.getByRole('button', { name: 'Xoá 0XDC2' }).click();
  await expect(h.locator('tbody tr')).toHaveCount(1);
  await sl.fill('0');
  await luu.click();
  await expect(h).toContainText('Thêm ít nhất một sản phẩm có số lượng lớn hơn 0.');
  await sl.fill('abc');
  await expect(h).toContainText('Số lượng chưa đúng: 0XDC1.');
  await sl.fill('9');
  await luu.click();
  await expect(h).toContainText('0XDC1 chỉ còn 100 Chai, không đủ để xuất 108 Chai.');
  expect([await so(), await ton('0XDC1')]).toEqual([0, 100]);
  await sl.fill('2');
  await h.getByLabel('Lý do xuất').selectOption('XHH01');
  await h.getByLabel('Ghi chú').fill('Vỡ khi bốc');
  await luu.click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText(/^Đã tạo phiếu XDC\S+\.$/);
  await expect(line(page)).toHaveCount(1);
  await expect(line(page)).toContainText('Huỷ hàng hỏng');
  expect([await so(), await ton('0XDC1')]).toEqual([1, 76]);
});

test('mất trả lời lúc lưu rồi bấm lại vẫn một phiếu, trừ tồn một lần', async ({ page }) => {
  await vao(page);
  await btn(page, 'Tạo phiếu mới').click();
  await them(page, '0XDC2');
  let lan = 0;
  await page.route('**/api/v1/kiot/xuat-dieu-chinh', async (r) => { if (r.request().method() !== 'POST' || lan++ > 0) return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  const luu = dialog(page).getByRole('button', { name: 'Tạo phiếu, trừ tồn ngay' });
  await luu.click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Gửi lại' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect([lan, await so(), await ton('0XDC2')]).toEqual([2, 2, 499]);
});

test('máy chủ đã lưu nhưng mất trả lời, đóng hộp, tải lại trang, mở lại rồi gửi: vẫn một phiếu, trừ tồn một lần', async ({ page }) => {
  const truoc = [await so(), await ton('0XDC2')] as [number, number];
  await vao(page);
  await btn(page, 'Tạo phiếu mới').click();
  await them(page, '0XDC2');
  await dialog(page).getByLabel('Số lượng 0XDC2').fill('4');
  await dialog(page).getByLabel('Lý do xuất').selectOption('XDT_641');
  await dialog(page).getByLabel('Ghi chú').fill('Quà khai trương');
  await page.route('**/api/v1/kiot/xuat-dieu-chinh', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await dialog(page).getByRole('button', { name: 'Tạo phiếu, trừ tồn ngay' }).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Huỷ (Esc)' }).click();
  await page.unroute('**/api/v1/kiot/xuat-dieu-chinh');
  expect([await so(), await ton('0XDC2')]).toEqual([truoc[0] + 1, truoc[1] - 4]);
  await page.reload();
  await btn(page, 'Tạo phiếu mới').click();
  const h = dialog(page), sl = h.getByLabel('Số lượng 0XDC2');
  await expect(h.getByRole('alert')).toContainText('Bấm Gửi lại: phiếu không ghi hai lần.');
  await expect(sl).toHaveValue('4');
  await expect(sl).toBeDisabled();
  await expect(h.getByLabel('Lý do xuất')).toHaveValue('XDT_641');
  await expect(h.getByLabel('Ghi chú')).toHaveValue('Quà khai trương');
  await expect(h.getByRole('button', { name: 'Tạo phiếu, trừ tồn ngay' })).toHaveCount(0);
  await h.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText(/^Đã tạo phiếu XDC\S+\.$/);
  expect([await so(), await ton('0XDC2')]).toEqual([truoc[0] + 1, truoc[1] - 4]);
  await btn(page, 'Tạo phiếu mới').click(); // xong rồi thì hộp mới trống
  await expect(sl).toHaveCount(0);
  await expect(h.getByRole('button', { name: 'Tạo phiếu, trừ tồn ngay' })).toBeEnabled();
});

test('chi tiết: đủ dòng, tổng, Excel; thu ngân không có nút huỷ; quản lý huỷ phải có lý do, tồn cộng lại', async ({ page, browser }) => {
  await vao(page);
  const mo = async (p: Page) => { await line(p, 'Huỷ hàng hỏng').click(); await expect(dialog(p)).toContainText(/Chi tiết phiếu XDC/); };
  await mo(page);
  await expect(dialog(page)).toContainText('Ghi chú: Vỡ khi bốc');
  await expect(dialog(page).locator('tbody td')).toHaveText(['1', '0XDC1', 'Nước rửa tay', '2', 'Thùng']);
  await expect(dialog(page).locator('tfoot')).toContainText('Tổng: 1 dòng');
  await expect(dialog(page).getByRole('button', { name: 'Huỷ phiếu' })).toHaveCount(0);
  const f = await file(page, 'Xuất Excel', dialog(page));
  expect(f.name).toMatch(/^XDC\S+\.xls$/);
  expect(f.rows.slice(1)).toEqual([['1', '0XDC1', 'Nước rửa tay', '2', 'Thùng'], ['Tổng: 1 dòng', '', '', '2', '']]);

  const ql = await (await browser.newContext()).newPage();
  await vao(ql, 'quan-ly@vi-du.test');
  await mo(ql);
  await dialog(ql).getByRole('button', { name: 'Huỷ phiếu' }).click();
  const yes = dialog(ql).getByRole('button', { name: 'Huỷ và cộng lại tồn' });
  await expect(yes).toBeDisabled();
  await dialog(ql).getByLabel('Lý do huỷ').fill('Lập nhầm');
  await ql.route('**/xuat-dieu-chinh/huy', async (r) => { await r.fetch(); await r.abort('connectionreset'); }, { times: 1 });
  await yes.click(); // huỷ xong ở máy chủ, mất trả lời, đóng hộp, mở lại: chỉ gửi lại đúng lần huỷ đó
  await expect(dialog(ql).getByRole('alert')).toContainText('Bấm Gửi lại');
  await dialog(ql).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await expect(line(ql, 'Huỷ hàng hỏng')).toContainText('Đã huỷ');
  await line(ql, 'Huỷ hàng hỏng').click();
  await expect(dialog(ql).getByLabel('Lý do huỷ')).toHaveValue('Lập nhầm');
  await expect(dialog(ql).getByLabel('Lý do huỷ')).toBeDisabled();
  await dialog(ql).getByRole('button', { name: 'Gửi lại' }).click();
  await expect(ql.getByRole('status')).toContainText('tồn đã cộng lại');
  await expect(line(ql, 'Huỷ hàng hỏng')).toContainText('Đã huỷ');
  expect(await ton('0XDC1')).toBe(100);
  await line(ql, 'Huỷ hàng hỏng').click();
  await expect(dialog(ql)).toContainText('Lý do huỷ: Lập nhầm');
  await expect(dialog(ql).getByRole('button', { name: 'Huỷ phiếu' })).toHaveCount(0);
  await ql.context().close();
});

test('danh sách: đủ cột, lọc từng cột ở máy chủ, chia trang 50, Excel lấy mọi trang đang lọc', async ({ page, request }) => {
  const post = await client(request), c = await lap(post, 'XDT_641', '0XDC2', '7');
  for (let i = 0; i < 10; i++) await Promise.all(Array.from({ length: 5 }, () => lap(post, 'XSD1', '0XDC2', '1'))); // năm phiếu một lượt cho nhanh
  await vao(page);
  await expect(page.locator('.st-table thead tr').first().locator('th')).toHaveText(['Mã phiếu', 'Lý do xuất', 'Trạng thái', 'SL dòng', 'Tổng SL', 'Ngày tạo']);
  const trang = page.getByRole('navigation', { name: 'Phân trang' });
  await expect(trang).toContainText('54 phiếu · Trang 1 / 2');
  await expect(line(page)).toHaveCount(50);
  await trang.getByRole('button', { name: 'Trang sau' }).click();
  await expect(line(page)).toHaveCount(4);
  await expect(trang.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  const day = await file(page, 'Xuất Excel');
  expect(day.name).toMatch(/^danh-sach-xuat-dieu-chinh-\d{12}\.xls$/);
  expect(day.rows).toHaveLength(55);

  const loc = async (cot: string, chu: string, n: number) => { await page.getByLabel(`Lọc ${cot}`).fill(chu); await expect(trang).toContainText(`${n} phiếu · Trang 1 /`); };
  await loc('Mã phiếu', c.issue_no!.toLowerCase(), 1); // đang ở trang 2: đổi bộ lọc phải về trang 1
  await expect(line(page)).toContainText(c.issue_no!);
  await loc('Mã phiếu', '', 54);
  await loc('Lý do xuất', 'huy hang', 1); await loc('Lý do xuất', '', 54);
  await loc('Trạng thái', 'da huy', 1); await loc('Trạng thái', '', 54);
  await loc('SL dòng', '2', 0); await expect(page.locator('.st-table tbody')).toContainText('Không có dòng khớp bộ lọc cột.'); await loc('SL dòng', '', 54);
  await loc('Ngày tạo', VN, 54);
  await loc('Ngày tạo', `01/01/${Number(TODAY.slice(0, 4)) - 1}`, 0); await loc('Ngày tạo', '', 54);
  await loc('Tổng SL', '7', 1);
  expect((await file(page, 'Xuất Excel')).rows.slice(1).map((r) => [r[1], r[5]])).toEqual([[c.issue_no, '7']]);
});
