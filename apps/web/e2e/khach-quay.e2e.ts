// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — E2E khách ở quầy: thêm khách không cần đơn, SĐT đã có, sửa khách khi cửa hàng bật, chip đang nợ mở lịch sử và thu nợ. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, KHACH, client, confirm, dialog, itemId, open, receipt, scan, search } from './mau';

const o = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const khoi = (p: Page) => p.locator('.ks-customer');
const hop = (p: Page) => dialog(p).filter({ has: p.getByTestId('customer-form') });
const nut = (p: Page, name: string) => hop(p).getByRole('button', { name, exact: true });
const choSua = (on: boolean) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,customer_edit}', $1::jsonb)`, [on ? '"on"' : '"off"']);
const hoSo = (phone: string) => query('SELECT name, address, tax_code AS mst, email FROM kiot_khach WHERE phone = $1', [phone]);
const chon = async (p: Page, phone: string, name: string) => { await o(p).fill(phone); await p.getByRole('option', { name: new RegExp(name) }).click(); };

test('thêm khách khi chưa có đơn: điền sẵn chữ đang gõ, sai ô nào báo ô đó, mất trả lời bấm lại vẫn một khách; bán ngay cho khách vừa thêm', async ({ page, request }) => {
  await (await client(request))('/api/v1/catalog/partner', { code: 'NCC-KQ', name: 'Công ty Bao bì', phone: '0933000999', kind: 'supplier' });
  await open(page, 'KQTHEM');
  await o(page).fill('0933000111');
  await page.getByRole('button', { name: '+ Thêm khách' }).click();
  await expect(hop(page)).toContainText('Thêm khách');
  await expect(hop(page).getByLabel('Số điện thoại')).toHaveValue('0933000111');
  await expect(hop(page).getByLabel('Tên khách')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(hop(page)).toContainText('Nhập tên khách');
  await expect(hop(page).getByLabel('Tên khách')).toHaveAttribute('aria-invalid', 'true');
  await hop(page).getByLabel('Tên khách').fill('Chị Quế');
  await hop(page).getByLabel('Mã số thuế').fill('123');
  await nut(page, 'Lưu khách').click();
  await expect(hop(page)).toContainText('Mã số thuế phải có 10 số');
  await expect(hop(page).getByLabel('Mã số thuế')).toHaveAttribute('aria-invalid', 'true');
  await hop(page).getByLabel('Mã số thuế').fill('0101234567');
  await hop(page).getByLabel('Địa chỉ').fill('5 Hàng Quạt');
  await hop(page).getByLabel('Số điện thoại').fill('0933000999'); // SĐT của nhà cung cấp: máy chủ từ chối, lỗi nằm ở ô SĐT
  await nut(page, 'Lưu khách').click();
  await expect(hop(page)).toContainText('SĐT này thuộc khách đã lưu trữ hoặc nhà cung cấp');
  await expect(hop(page).getByLabel('Số điện thoại')).toHaveAttribute('aria-invalid', 'true');
  await hop(page).getByLabel('Số điện thoại').fill('0933000111');
  let lan = 0;
  await page.route('**/api/v1/kiot/khach', async (r) => { if (r.request().method() !== 'POST' || lan++ > 0) return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await nut(page, 'Lưu khách').click();
  await expect(nut(page, 'Lưu khách')).toBeEnabled();
  await nut(page, 'Lưu khách').click();
  await expect(hop(page)).toHaveCount(0);
  await expect(khoi(page).getByRole('status')).toHaveText('Đã thêm khách Chị Quế (0933000111)');
  expect(await hoSo('0933000111')).toEqual([{ name: 'Chị Quế', address: '5 Hàng Quạt', mst: '0101234567', email: '' }]);
  for (const [label, value] of [['Mã KH', '0933000111'], ['Tên KH', 'Chị Quế'], ['Địa chỉ', '5 Hàng Quạt'], ['MST', '0101234567'], ['Email', '']] as const) await expect(khoi(page).getByLabel(label, { exact: true })).toHaveValue(value);
  await expect(page.getByRole('button', { name: '+ Thêm khách' })).toHaveCount(0);
  await expect(khoi(page).getByRole('button', { name: 'Sửa địa chỉ' })).toBeDisabled(); // cửa hàng chưa bật
  await expect(search(page)).toBeFocused();
  await scan(page, HANG.khan.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toContainText('Chị Quế');
  expect(await query(`SELECT s.partner_code AS code, s.partner_phone AS phone FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'KQTHEM'`)).toEqual([{ code: '0933000111', phone: '0933000111' }]);
});

test('gõ SĐT đã có khách: hộp chuyển sang khách đó; chưa bật sửa thì chỉ xem và chọn, đổi sang số khác thì về thêm khách mới', async ({ page }) => {
  await open(page, 'KQTHEM');
  await page.getByRole('button', { name: '+ Thêm khách' }).click();
  await hop(page).getByLabel('Số điện thoại').fill(KHACH.phone);
  await expect(hop(page)).toContainText('Khách đã có');
  await expect(hop(page).getByLabel('Tên khách')).toHaveValue(KHACH.name);
  await expect(hop(page).getByLabel('Tên khách')).not.toBeEditable();
  await hop(page).getByLabel('Số điện thoại').fill('0933000222');
  await expect(hop(page).getByLabel('Tên khách')).toHaveValue('');
  await expect(nut(page, 'Lưu khách')).toBeVisible();
  await hop(page).getByLabel('Số điện thoại').fill(KHACH.phone);
  await nut(page, 'Chọn khách này').click();
  await expect(khoi(page).getByLabel('Mã KH')).toHaveValue(KHACH.code);
  expect(await hoSo('0933000222')).toEqual([]);
  await page.getByRole('button', { name: 'Khách mua hôm nay' }).click();
  await expect(page).toHaveURL(/#\/don-hang/);
});

test('cửa hàng bật sửa khách: sửa ngay ở khối khách và ở màn Khách hàng, ô trống giữ giá trị cũ, SĐT không đổi', async ({ page, request }) => {
  await (await client(request))('/api/v1/kiot/khach', { phone: '0933000333', name: 'Anh Ba', address: '1 Phố Huế', email: 'ba@vi-du.test' });
  await choSua(true);
  try {
    await open(page, 'KQSUA');
    await chon(page, '0933000333', 'Anh Ba');
    await khoi(page).getByRole('button', { name: 'Sửa địa chỉ' }).click();
    await expect(hop(page)).toContainText('SĐT 0933000333 không đổi được');
    await expect(hop(page).getByLabel('Số điện thoại')).toHaveCount(0);
    await hop(page).getByLabel('Email').fill('sai');
    await nut(page, 'Lưu').click();
    await expect(hop(page)).toContainText('Email chưa đúng dạng');
    await hop(page).getByLabel('Email').fill('');
    await hop(page).getByLabel('Địa chỉ').fill('9 Phố Huế');
    await nut(page, 'Lưu').click();
    await expect(khoi(page).getByRole('status')).toHaveText('Đã lưu khách Anh Ba (0933000333)');
    await expect(khoi(page).getByLabel('Địa chỉ', { exact: true })).toHaveValue('9 Phố Huế');
    await expect(khoi(page).getByLabel('Email', { exact: true })).toHaveValue('ba@vi-du.test');
    await page.getByRole('button', { name: 'Lịch sử khách tại shop' }).click();
    const lichSu = page.getByRole('region', { name: 'Lịch sử đơn hàng · Anh Ba' });
    await lichSu.getByRole('button', { name: 'Sửa', exact: true }).click();
    await hop(page).getByLabel('Tên khách').fill('Anh Ba Huế');
    await nut(page, 'Lưu').click();
    await expect(page.getByRole('region', { name: 'Lịch sử đơn hàng · Anh Ba Huế' })).toContainText('9 Phố Huế');
    expect(await hoSo('0933000333')).toEqual([{ name: 'Anh Ba Huế', address: '9 Phố Huế', mst: '', email: 'ba@vi-du.test' }]);
    // gõ SĐT cũ ở hộp Thêm khách: sửa rồi chọn luôn
    await page.goto('/#/ban-hang');
    await page.getByRole('button', { name: 'Bỏ chọn khách (về khách lẻ)' }).click();
    await page.getByRole('button', { name: '+ Thêm khách' }).click();
    await hop(page).getByLabel('Số điện thoại').fill('0933000333');
    await expect(hop(page).getByLabel('Tên khách')).toHaveValue('Anh Ba Huế');
    await hop(page).getByLabel('Mã số thuế').fill('0109999999');
    await nut(page, 'Lưu và chọn').click();
    await expect(khoi(page).getByLabel('MST', { exact: true })).toHaveValue('0109999999');
  } finally { await choSua(false); }
});

test('khách đang nợ: chip ghi số còn nợ, bấm mở lịch sử khách rồi thu nợ từng đơn; thu hết thì chip mất; khách không nợ không có chip', async ({ page, request }) => {
  const post = await client(request);
  await post('/api/v1/kiot/khach', { phone: '0933000444', name: 'Cô Nợ' });
  await post('/api/v1/kiot/ban-hang', { quay: 'KQNO', partner_code: '0933000444', partner_name: 'Cô Nợ', partner_phone: '0933000444', lines: [{ line_key: 'a', item_id: await itemId(HANG.sua.sku), unit: 'Lon', qty: '1' }], payments: [{ method: 'TM', amount: '130000' }], debt: '300000' });
  await open(page, 'KQNO');
  const chip = page.getByRole('button', { name: /^Đang nợ/ });
  await chon(page, '0933000444', 'Cô Nợ');
  await expect(chip).toHaveText('Đang nợ 300.000 · Thu nợ');
  await chip.click();
  await page.getByRole('region', { name: 'Lịch sử đơn hàng · Cô Nợ' }).getByRole('button', { name: 'Thu nợ' }).click();
  await dialog(page).getByRole('radio', { name: 'Tiền mặt' }).click();
  await dialog(page).getByRole('button', { name: 'Thu nợ', exact: true }).click();
  await expect(page.getByTestId('debt-remaining')).toHaveText('0');
  await page.goto('/#/ban-hang');
  await expect(khoi(page).getByLabel('Tên KH')).toHaveValue('Cô Nợ'); // giỏ còn nguyên khách
  await expect(chip).toHaveCount(0);
  expect(await query(`SELECT sum(amount)::int AS thu FROM kiot_debt_receipt WHERE partner_code = '0933000444'`)).toEqual([{ thu: 300000 }]);
});
