// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:51 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — E2E tra mã số thuế, bản PDF, gửi email, nút hoá đơn ở hộp trả hàng, trên API + PostgreSQL thật. Nhà cung cấp và nguồn tra là GIẢ LẬP.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const box = (p: Page) => p.getByTestId('einvoice'), o = (p: Page, ten: string) => box(p).getByLabel(ten, { exact: true }), nut = (p: Page, ten: string) => dialog(p).getByRole('button', { name: ten, exact: true });
const QL = 'quan-ly@vi-du.test';
let sale = { sale_id: '', sale_no: '' };
test.beforeEach(async ({ request }) => {
  await noi('kiot');
  sale = await (await client(request))('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '2' }], payments: [{ method: 'TM', amount: '200000' }] }) as unknown as typeof sale;
});
test.afterAll(() => noi('none'));
const mo = async (p: Page, ai?: string) => { await open(p, 'THUE', ai); await p.getByRole('link', { name: 'Gửi thuế' }).click(); await p.getByText(sale.sale_no, { exact: true }).click(); await expect(box(p)).toHaveAttribute('data-state', 'none'); };

test('gõ mã số thuế rồi rời ô: tự điền và khoá tên công ty, địa chỉ; đổi mã thì mở khoá; căn cước và mã lạ thì nhắc gõ tay, vẫn gửi được', async ({ page }) => {
  await mo(page);
  await o(page, 'Tên người mua').fill('Khách lẻ');
  await box(page).getByLabel(/^Mã số thuế/).fill('0312345678');
  await o(page, 'Địa chỉ').focus();
  await expect(o(page, 'Tên công ty')).toHaveValue('CÔNG TY GIẢ LẬP HOẠT ĐỘNG');
  await expect(o(page, 'Tên công ty')).toHaveAttribute('readonly', '');
  await expect(o(page, 'Địa chỉ')).toHaveAttribute('readonly', '');
  await expect(o(page, 'Tên người mua')).toHaveValue(''); // nhãn khách lẻ được dọn để gõ tên thật
  await box(page).getByLabel(/^Mã số thuế/).fill('0312345679');
  await expect(o(page, 'Địa chỉ')).not.toHaveAttribute('readonly', '');
  await nut(page, 'Tra cứu mã số thuế').click();
  await expect(box(page)).toContainText('Đơn vị này đang ở trạng thái: Ngừng hoạt động');
  await expect(o(page, 'Địa chỉ')).not.toHaveAttribute('readonly', ''); // đơn vị không có địa chỉ thì ô vẫn gõ được
  await box(page).getByLabel(/^Mã số thuế/).fill('001099012345');
  await o(page, 'Tên người mua').focus();
  await expect(box(page)).toContainText('Mã căn cước cá nhân');
  await box(page).getByLabel(/^Mã số thuế/).fill('0101243150');
  await o(page, 'Tên người mua').fill('Chị Mẫu');
  await expect(box(page)).toContainText('Mã số thuế không tồn tại');
  await o(page, 'Địa chỉ').fill('1 phố Mẫu');
  await nut(page, 'Gửi thuế').click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
});

test('hoá đơn xong: tự gửi email, xem và tải PDF, gửi thêm cho nhiều người; trả hàng xong có nút hoá đơn điều chỉnh, gửi rồi cũng có PDF', async ({ page }) => {
  await mo(page, QL);
  await expect(nut(page, 'Xem PDF')).toHaveCount(0);
  await o(page, 'Email').fill('hong@khong-co.invalid');
  await nut(page, 'Gửi thuế').click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await nut(page, 'Nhật ký').click();
  await expect(box(page)).toContainText('Email: chưa gửi được');
  await page.reload();
  await expect(box(page)).toContainText('Chưa gửi được email. hong@khong-co.invalid');
  await nut(page, 'Xem PDF').click();
  await expect(box(page).locator('iframe')).toHaveAttribute('src', /^blob:/);
  const down = page.waitForEvent('download');
  await box(page).getByRole('link', { name: 'Tải PDF' }).click();
  const f = await down;
  expect(f.suggestedFilename()).toMatch(/^hoa-don-GIALAP\d{7}\.pdf$/);
  expect((await readFile(await f.path())).toString('latin1')).toContain('KHONG CO GIA TRI');
  await nut(page, 'Gửi email').click();
  await box(page).getByLabel('Email 1', { exact: true }).fill('sai');
  await nut(page, 'Gửi hoá đơn').click();
  await expect(box(page).getByRole('alert')).toContainText('Email không hợp lệ: sai');
  await box(page).getByLabel('Email 1', { exact: true }).fill('mot@vidu.vn');
  await nut(page, 'Thêm email').click();
  await box(page).getByLabel('Email 2', { exact: true }).fill('hai@vidu.vn');
  await nut(page, 'Gửi hoá đơn').click();
  await expect(box(page)).toContainText('Đã gửi tới mot@vidu.vn, hai@vidu.vn', { timeout: 15_000 }); // vòng nền gửi, hộp tự hỏi lại
  await nut(page, 'Đóng').last().click();

  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  await page.getByLabel('Mã đơn').fill(sale.sale_no);
  await page.getByRole('button', { name: 'Hoàn / đổi' }).click();
  await page.getByLabel(`Hoàn ${HANG.ao.name}`).fill('1');
  await page.getByTestId('return').getByLabel('Lý do').fill('Khách đổi ý');
  await nut(page, 'Xác nhận hoàn').click();
  await expect(page.getByTestId('return-total')).toBeVisible();
  await nut(page, 'Gửi hoá đơn điều chỉnh').click();
  await expect(page.getByTestId('adjustment')).toHaveAttribute('data-state', 'none');
  await nut(page, 'Gửi hoá đơn điều chỉnh').click();
  await expect(page.getByTestId('adjustment')).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await nut(page, 'Xem PDF').click();
  await expect(page.getByTestId('adjustment').getByRole('link', { name: 'Tải PDF' })).toHaveAttribute('download', /^hoa-don-dieu-chinh-GIALAP/);
});
