// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:00 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — E2E lịch sử hoàn hàng và duyệt trả trên API + PostgreSQL thật: cột, lọc, Excel, chi tiết, đơn gốc, mất mạng, danh sách bị cắt; tình trạng hàng; trả quá hạn và khác cửa hàng có người thứ hai duyệt; đơn có hoá đơn mã số thuế.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, dialog, itemId, open } from './mau';

const QL = 'quan-ly@vi-du.test', CHU = 'chu-tra@vi-du.test', KHO = 'KTRALAI';
const qty = (p: Page, name: string) => dialog(p).getByLabel(`Hoàn ${name}`);
const luat = (branch: string, x: { mst?: string; kho?: string; nhan?: boolean }) => query(`INSERT INTO kiot_luat_tra (tenant_id, chi_nhanh, tax_code, bad_kho, accept_other, reason, updated_by, updated_by_name)
  VALUES ((SELECT id FROM tenants WHERE code = 'e2e'), $1, $2, $3, $4, 'thử', 'e2e', 'e2e') ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET tax_code = EXCLUDED.tax_code, bad_kho = EXCLUDED.bad_kho, accept_other = EXCLUDED.accept_other`, [branch, x.mst ?? '', x.kho ?? '', x.nhan ?? true]);
const lui = (no: string) => query('UPDATE kiot_sale SET business_date = business_date - 10 WHERE sale_no = $1', [no]);
const ban = async (post: Awaited<ReturnType<typeof client>>, quay: string, them: object = {}) => post('/api/v1/kiot/ban-hang', { quay, lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '3' }], payments: [{ method: 'TM', amount: '105000' }], ...them });
const phieuCua = (no: string) => query(`SELECT r.return_no, r.late, r.approval_note, (SELECT json_agg(json_build_array(l.unit_qty::float, l.condition, l.kho) ORDER BY l.id) FROM kiot_return_line l WHERE l.return_id = r.id) AS lines
  FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id WHERE s.sale_no = $1 ORDER BY r.id`, [no]);

test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ duyệt', password_hash, 'owner', now() FROM users WHERE email = $2 ON CONFLICT DO NOTHING`, [CHU, QL]);
  await luat('CNTA', { kho: KHO });
});

test('lịch sử hoàn hàng: mặc định hôm nay, đủ cột, lọc theo cột và hình thức, Excel đúng phiếu đang lọc, chi tiết phiếu có kho hàng lỗi, mở được đơn gốc', async ({ page, request }) => {
  const post = await client(request);
  const s = await ban(post, 'TRAQA', { partner_name: 'Bà Trả', partner_phone: '0955000001' });
  const loi = await post('/api/v1/kiot/tra-hang', { quay: 'TRAQA', sale_no: s.sale_no, lines: [{ line_key: 'a', qty: '1', condition: 'bad' }], reason: 'thủng gói', refund_method: 'TM' });
  const ck = await post('/api/v1/kiot/tra-hang', { quay: 'TRAQA', sale_no: s.sale_no, lines: [{ line_key: 'a', qty: '2' }], reason: 'mua dư', refund_method: 'CK' });
  await open(page, 'TRAQA', QL);
  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  const homNay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const ngay = page.locator('.ks-filters .bz-date input');
  await expect(ngay.nth(0)).toHaveValue(homNay);
  await expect(ngay.nth(1)).toHaveValue(homNay);
  const dong = (no: string) => page.locator('.ks-orders tbody tr').filter({ hasText: no });
  for (const x of [loi.return_no!, s.sale_no!, 'Bà Trả', '0955000001', '35.000', 'thủng gói', 'Tiền mặt', homNay]) await expect(dong(loi.return_no!)).toContainText(x);
  await expect(dong(loi.return_no!).getByTitle(`1 Gói ${HANG.khan.name} (Lỗi, hết hạn)`)).toHaveText('1');
  const loc = (cot: string) => page.locator('.bz-grid-filter input').nth(['STT', 'Mã hoàn', 'Đơn gốc', 'Khách hàng', 'SĐT', 'Tổng tiền', 'Số món', 'Ngày tạo', 'Lý do'].indexOf(cot)), rows = page.locator('.ks-orders tbody tr');
  await loc('Đơn gốc').fill(s.sale_no!);
  await expect(rows).toHaveCount(2);
  for (const [cot, chu, con] of [['Khách hàng', 'ba tra', 2], ['SĐT', '0955000001', 2], ['Lý do', 'thung', 1], ['Tổng tiền', '>40000', 1], ['Số món', '1', 1], ['Ngày tạo', homNay.slice(0, 5), 2], ['Mã hoàn', loi.return_no!, 1]] as const) {
    await loc(cot).fill(chu);
    await expect(rows, cot).toHaveCount(con);
    await loc(cot).fill('');
    await expect(rows).toHaveCount(2);
  }
  await page.getByRole('combobox', { name: 'Hoàn bằng' }).selectOption('CK');
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId('returns-total')).toHaveText('70.000');
  const [tai] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất Excel' }).click()]);
  expect(tai.suggestedFilename()).toMatch(/^hoan-hang-\d{4}-\d\d-\d\d-\d{4}-\d\d-\d\d-\d{12}\.xls$/);
  const tep = readFileSync((await tai.path())!, 'utf8');
  expect([tep.includes(ck.return_no!), tep.includes(loi.return_no!), tep.includes('Tổng 1 phiếu')]).toEqual([true, false, true]);
  await loc('Lý do').fill('khong-co-dau');
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  await expect(page.getByText('Không có phiếu hoàn nào để xuất.')).toBeVisible();
  await loc('Lý do').fill('');
  await page.getByRole('combobox', { name: 'Hoàn bằng' }).selectOption('');
  await dong(loi.return_no!).click();
  const doc = page.getByTestId('return-doc');
  for (const x of [s.sale_no!, 'Bà Trả', '0955000001', 'Tiền mặt', 'thủng gói', HANG.khan.name, 'Lỗi, hết hạn', `về kho ${KHO}`, 'Đã trả khách 35.000 bằng Tiền mặt']) await expect(doc).toContainText(x);
  await expect(page.getByTestId('return-doc-total')).toHaveText('35.000');
  await dialog(page).getByRole('button', { name: 'Xem đơn gốc' }).click();
  await expect(page).toHaveURL(/#\/don-hang\//);
  await expect(dialog(page)).toContainText(s.sale_no!);
});

test('mất mạng lúc tải thì nói phải chờ có mạng, có mạng lại bấm thử lại là thấy; danh sách bị cắt thì nói còn bao nhiêu phiếu', async ({ page, request }) => {
  const post = await client(request), s = await ban(post, 'TRAQA');
  const r = await post('/api/v1/kiot/tra-hang', { quay: 'TRAQA', sale_no: s.sale_no, lines: [{ line_key: 'a', qty: '1' }], reason: 'mua dư', refund_method: 'TM' });
  await open(page, 'TRAQA', QL);
  const url = '**/api/v1/kiot/tra-hang?*';
  await page.route(url, (route) => route.abort('internetdisconnected'));
  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  await expect(page.locator('.ks-orders')).toContainText('Mất kết nối: hoàn và đổi hàng phải chờ có mạng lại.');
  await page.unroute(url);
  await page.route(url, async (route) => { const got = await route.fetch(), body = await got.json(); body.data.count = 5400; await route.fulfill({ response: got, json: body }); });
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.locator('.ks-orders tbody tr').filter({ hasText: r.return_no! })).toHaveCount(1);
  await expect(page.getByRole('alert').filter({ hasText: 'trên 5400 phiếu' })).toBeVisible();
});

test('quá hạn: gửi yêu cầu, người gửi không tự duyệt được, chủ duyệt, quản lý lập phiếu đúng nội dung đã khoá', async ({ page, browser, request }) => {
  const post = await client(request), s = await ban(post, 'TRAQA');
  await lui(s.sale_no!);
  await open(page, 'TRAQA', QL);
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'ask');
  await dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(dialog(page)).toContainText('Chọn số lượng cần hoàn.');
  await qty(page, HANG.khan.name).fill('2');
  await dialog(page).getByLabel(`Tình trạng ${HANG.khan.name}`).selectOption('bad');
  await dialog(page).getByLabel('Lý do', { exact: true }).fill('khách đi xa');
  await dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'wait');
  await expect(page.getByTestId('approval')).toContainText('khách đi xa');
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.getByRole('link', { name: 'Yêu cầu duyệt' }).click();
  const xin = (p: Page) => p.locator('.ks-orders tbody tr').filter({ hasText: s.sale_no! });
  await expect(xin(page)).toContainText('Bạn gửi yêu cầu này, người khác duyệt.');
  await expect(xin(page).getByRole('button', { name: 'Duyệt' })).toHaveCount(0);

  const chu = await (await browser.newContext()).newPage();
  await open(chu, 'TRAQA', CHU);
  await chu.goto('/#/hoan-hang/yeu-cau');
  await xin(chu).getByRole('button', { name: 'Duyệt' }).click();
  await expect(dialog(chu)).toContainText('Lỗi, hết hạn');
  await dialog(chu).getByLabel('Ghi chú (không bắt buộc)').fill('khách quen');
  await dialog(chu).getByRole('button', { name: 'Duyệt' }).click();
  await expect(xin(chu)).toContainText('Đã duyệt');
  await chu.context().close();

  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'approved');
  await expect(page.getByTestId('approval')).toContainText('Chủ duyệt đã duyệt: khách quen');
  await expect(qty(page, HANG.khan.name)).toHaveValue('2');
  await expect(qty(page, HANG.khan.name)).toBeDisabled();
  await expect(dialog(page).getByLabel(`Tình trạng ${HANG.khan.name}`)).toHaveValue('bad');
  await expect(dialog(page).getByLabel('Lý do', { exact: true })).toHaveValue('khách đi xa');
  await dialog(page).getByRole('button', { name: 'Xác nhận hoàn' }).click();
  await expect(page.getByTestId('return-total')).toHaveText('70.000');
  expect(await phieuCua(s.sale_no!)).toMatchObject([{ late: true, approval_note: 'khách quen', lines: [[2, 'bad', KHO]] }]);
});

test('bị từ chối: hộp hoàn nói ai từ chối và vì sao, gửi lại được; bấm Kiểm tra lại thấy quyết định mới', async ({ page, request }) => {
  const s = await ban(await client(request), 'TRAQA'), chu = await client(request, CHU);
  await lui(s.sale_no!);
  await open(page, 'TRAQA', QL);
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await qty(page, HANG.khan.name).fill('1');
  await dialog(page).getByLabel('Lý do', { exact: true }).fill('đổi ý');
  await dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'wait');
  const id = (await query('SELECT y.id::text FROM kiot_yeu_cau_tra y JOIN kiot_sale s ON s.id = y.sale_id WHERE s.sale_no = $1', [s.sale_no]))[0]!.id;
  await chu(`/api/v1/kiot/tra-hang/yeu-cau/${id}/quyet-dinh`, { approve: false, note: 'hàng đã dùng' });
  await dialog(page).getByRole('button', { name: 'Kiểm tra lại' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'ask');
  await expect(page.getByTestId('approval')).toContainText('Chủ duyệt đã từ chối: hàng đã dùng');
  await expect(dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' })).toBeEnabled();
  expect(await phieuCua(s.sale_no!)).toEqual([]);
});

test('đơn cửa hàng khác: khác mã số thuế thì chặn; cùng mã mà nơi này không nhận thì xin duyệt; chưa khai kho thì không chọn được hàng lỗi', async ({ page, request }) => {
  const s = await ban(await client(request), 'TRAQA'), chu = await client(request, CHU);
  await luat('CNTA', { kho: KHO, mst: '0101243150' });
  await luat('CNTB', { mst: '0100109106' });
  await open(page, 'TRAQB', QL);
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await expect(dialog(page).getByRole('alert')).toContainText('khác mã số thuế');
  await expect(dialog(page).getByRole('button', { name: 'Xác nhận hoàn' })).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await luat('CNTB', { mst: '0101243150', nhan: false });
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await expect(page.getByTestId('approval')).toContainText('Đơn bán ở cửa hàng khác');
  await expect(dialog(page)).toContainText('Chi nhánh chưa khai kho hàng trả lại');
  await expect(dialog(page).getByLabel(`Tình trạng ${HANG.khan.name}`).locator('option', { hasText: 'Lỗi, hết hạn' })).toBeDisabled();
  await qty(page, HANG.khan.name).fill('1');
  await dialog(page).getByLabel('Lý do', { exact: true }).fill('tiện đường');
  await dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'wait');
  const id = (await query('SELECT y.id::text FROM kiot_yeu_cau_tra y JOIN kiot_sale s ON s.id = y.sale_id WHERE s.sale_no = $1', [s.sale_no]))[0]!.id;
  await chu(`/api/v1/kiot/tra-hang/yeu-cau/${id}/quyet-dinh`, { approve: true, note: '' });
  await dialog(page).getByRole('button', { name: 'Kiểm tra lại' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'approved');
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await dialog(page).getByRole('button', { name: 'Xác nhận hoàn' }).click();
  await expect(page.getByTestId('return-total')).toHaveText('35.000');
  const no = (await phieuCua(s.sale_no!))[0]!.return_no as string;
  await dialog(page).getByRole('button', { name: 'Đóng' }).last().click();
  await page.locator('.ks-orders tbody tr').filter({ hasText: no }).click();
  await expect(page.getByTestId('return-doc')).toContainText('Nơi bán đơn gốcCNTA');
});

test('đơn đã lên hoá đơn có mã số thuế: quản lý thấy câu chuyển kế toán và không lập được phiếu', async ({ page, request }) => {
  const s = await ban(await client(request), 'TRAQA');
  await query(`INSERT INTO kiot_einvoice (tenant_id, sale_id, state, buyer, invoice_no, invoice_date, created_by) SELECT tenant_id, id, 'done', '{"tax_code":"0101243150"}'::jsonb, 'TRA-E2E-1', business_date, 'e2e' FROM kiot_sale WHERE sale_no = $1`, [s.sale_no]);
  await open(page, 'TRAQA', QL);
  await page.goto(`/#/hoan-hang?don=${s.sale_no}`);
  await expect(dialog(page).getByRole('alert')).toContainText('0101243150');
  await expect(dialog(page).getByRole('alert')).toContainText('kế toán lập phiếu trả');
  await expect(dialog(page).getByRole('button', { name: 'Xác nhận hoàn' })).toBeDisabled();
  await expect(dialog(page).getByRole('button', { name: 'Đổi hàng' })).toBeDisabled();
});
