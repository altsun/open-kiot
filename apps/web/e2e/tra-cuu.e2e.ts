// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:28 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — E2E tra cứu lịch sử toàn quốc trên API + PostgreSQL thật: mở từ khối khách, gõ một phần số hoặc tên, nhiều khách khớp, mua ở chi nhánh nào, đơn nào, bán tiếp.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, itemId, open } from './mau';

const o = (p: Page) => p.getByLabel('SĐT hoặc tên khách');
const nut = (p: Page, ten: string | RegExp) => p.getByRole('button', { name: ten, exact: true });
const shop = (p: Page) => p.getByRole('region', { name: 'Shop đã mua' }).getByRole('button');
const don = (p: Page) => p.getByRole('region', { name: 'Đơn của khách' });
const the = (p: Page) => p.getByRole('region', { name: /^Khách / });
const tra = async (p: Page, chu: string) => { await o(p).fill(chu); await p.keyboard.press('Enter'); };

test('tra khách ở mọi chi nhánh: câu báo khi gõ thiếu, chọn trong nhiều khách khớp, thẻ khách, Shop đã mua lọc đơn, mở chi tiết rồi quay lại, Bán tiếp', async ({ page, request }) => {
  const post = await client(request);
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNTC' WHERE tenant_id = 9001 AND code = 'TRACUUB'");
  await post('/api/v1/catalog/partner', { code: 'KH-TC1', name: 'Cô Thuỷ Tiên', phone: '0977889255', kind: 'customer', address: '5 Hàng Bài' });
  await post('/api/v1/catalog/partner', { code: 'KH-TC2', name: 'Anh Tiến Thuỷ', phone: '0966119255', kind: 'customer' });
  const [sua, khan] = await Promise.all([HANG.sua, HANG.khan].map((x) => itemId(x.sku)));
  const ban = (quay: string, item: string, unit: string, qty: string, tien: string, more: object = { payments: [{ method: 'TM', amount: tien }] }) =>
    post('/api/v1/kiot/ban-hang', { quay, partner_code: 'KH-TC1', lines: [{ line_key: 'a', item_id: item, unit, qty }], ...more });
  const xa = await ban('TRACUUB', sua!, 'Lon', '1', '430000');
  const gan = await ban('TRACUU', khan!, 'Gói', '3', '105000');
  const huy = await ban('TRACUU', khan!, 'Gói', '1', '', { payments: [{ method: 'QR', amount: '35000' }], qr_wait: true });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(huy.sale_id!)}/huy`, {});

  await open(page, 'TRACUU');
  await nut(page, 'Lịch sử toàn quốc').click();
  await expect(page.getByRole('heading', { name: 'Tra cứu lịch sử toàn quốc' })).toBeVisible();
  await expect(o(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Nhập số điện thoại hoặc tên khách rồi bấm Tra cứu.');
  await tra(page, '55');
  await expect(page.getByRole('status')).toHaveText('Gõ ít nhất 3 số của SĐT.');
  await tra(page, '0977000111');
  await expect(page.getByRole('status')).toHaveText('Không có khách nào dùng SĐT 0977000111.');
  await tra(page, 'khong ai ten nay');
  await expect(page.getByRole('status')).toHaveText('Không có khách nào tên khớp "khong ai ten nay".');

  await o(page).fill('9255');
  await nut(page, 'Tra cứu').click();
  const khop = page.getByRole('group', { name: 'Khách khớp' });
  await expect(khop).toContainText('Có 2 khách khớp:');
  await khop.getByRole('button', { name: 'Anh Tiến Thuỷ · 0966119255' }).click();
  await expect(the(page)).toContainText('Anh Tiến Thuỷ');
  await expect(page.getByTestId('tc-shops')).toHaveText('0');
  await expect(don(page)).toContainText('Chưa có đơn hàng nào.');
  await khop.getByRole('button', { name: 'Cô Thuỷ Tiên · 0977889255' }).click();
  await expect(the(page)).toContainText('5 Hàng Bài');
  await expect(page.getByTestId('tc-shops')).toHaveText('2');
  await expect(page.getByTestId('tc-orders')).toHaveText('2'); // đơn huỷ không tính
  await expect(page.getByTestId('tc-total')).toHaveText('535.000');
  await expect(page.getByTestId('tc-last')).toHaveText(/\d\d:\d\d/);

  await expect(shop(page)).toHaveCount(3);
  await expect(shop(page).nth(0)).toContainText('Tất cả shop');
  await expect(shop(page).nth(0)).toContainText('2 đơn · 535.000');
  await expect(shop(page).nth(1)).toContainText('1 đơn · 105.000'); // nơi mua gần nhất đứng trước
  await expect(shop(page).nth(2)).toContainText('CNTC');
  const dong = don(page).locator('tbody tr');
  await expect(dong).toHaveCount(3);
  await expect(dong.filter({ hasText: huy.sale_no! })).toContainText('Đã huỷ');
  await expect(dong.filter({ hasText: gan.sale_no! }).locator('td[data-l="Số món"]')).toHaveText('3');
  await shop(page).nth(2).click();
  await expect(shop(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(don(page)).toContainText('Đơn của khách tại CNTC');
  await expect(dong).toHaveCount(1);
  await expect(dong).toContainText(xa.sale_no!);
  await expect(dong).toContainText('430.000');
  await expect(page.getByTestId('tc-total')).toHaveText('535.000'); // thẻ khách vẫn là số của mọi chi nhánh
  await shop(page).nth(1).click();
  await expect(dong).toHaveCount(2);
  await shop(page).nth(2).click();
  await expect(dong).toHaveCount(1);
  await dong.click();
  await expect(page.getByTestId('order-detail')).toContainText('430.000');
  await page.goBack();
  await expect(dong).toHaveCount(1); // chỗ đang xem còn nguyên
  await nut(page, 'Xoá').click();
  await expect(o(page)).toHaveValue('');
  await expect(the(page)).toHaveCount(0);

  await tra(page, 'thuy tien');
  await khop.getByRole('button', { name: /^Cô Thuỷ Tiên/ }).click();
  await nut(page, 'Bán tiếp').click();
  await expect(page.getByLabel('Mã KH')).toHaveValue('KH-TC1');
  await expect(page).toHaveURL(/#\/ban-hang/);
  await page.getByRole('button', { name: 'Tra lịch sử mua toàn quốc' }).click(); // quả địa cầu, cả khi đã chọn khách
  await expect(page.getByRole('heading', { name: 'Tra cứu lịch sử toàn quốc' })).toBeVisible();
});

test('tra không được thì báo và tra lại được; đổi sang khách khác khi đang tải thì không hiện số của khách trước', async ({ page }) => {
  await open(page, 'TRACUU');
  await page.goto('/#/tra-cuu');
  await page.route('**/api/v1/kiot/khach?**', (r) => r.abort());
  await tra(page, '9255');
  await expect(page.getByText('Không tra được, thử lại sau.')).toBeVisible();
  await page.unroute('**/api/v1/kiot/khach?**');
  let tha = () => {};
  const cho = new Promise<void>((r) => { tha = r; });
  await page.route('**/khach/KH-TC2/tra-cuu**', async (r) => { await cho; await r.continue(); });
  await page.getByRole('button', { name: 'Thử lại' }).click();
  const khop = page.getByRole('group', { name: 'Khách khớp' });
  await khop.getByRole('button', { name: /^Cô Thuỷ Tiên/ }).click();
  await expect(page.getByTestId('tc-total')).toHaveText('535.000');
  await khop.getByRole('button', { name: /^Anh Tiến Thuỷ/ }).click();
  await expect(page.getByTestId('tc-total')).toHaveCount(0);
  tha();
  await expect(page.getByTestId('tc-total')).toHaveText('0');
});
