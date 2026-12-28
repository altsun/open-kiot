// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:03 PM Johnny Chu - Chu Hoàng Anh] L1-CA — E2E ca bán trên API + PostgreSQL thật: mở ca, số liệu ca, đếm két, chặn khi còn việc dở, vẫn chốt có lý do, in phiếu, mở ca mới.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, KHACH, client, confirm, dialog, itemId, loseReplies, open, row, scan, signIn, spyPrint } from './mau';

const ca = (quay: string) => query(`SELECT c.status, c.opening_cash::text AS opening, c.counted_cash::text AS counted, c.expected_cash::text AS expected, c.difference::text AS diff, c.note, c.report->>'forced' AS forced, c.report->'cash_count' AS count, c.report->>'cash_other' AS other
  FROM kiot_ca c JOIN kiot_quay q ON q.id = c.quay_id AND q.tenant_id = c.tenant_id WHERE q.code = $1 ORDER BY c.id`, [quay]);
const field = (p: Page) => p.getByTestId('shift');
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const stat = (p: Page, id: string) => p.getByTestId(`shift-${id}`);
const sheets = (p: Page, denom: string) => p.getByLabel(`Số tờ ${denom}`, { exact: true });
const goShift = (p: Page) => p.getByRole('link', { name: 'Ca bán' }).click();

test('ca trọn vòng: mở ca từ ô Chưa mở ca, xem số liệu, đếm két thiếu / thừa / khớp, chốt một lần, in phiếu, mở ca mới', async ({ page, request }) => {
  const printed = await spyPrint(page);
  await open(page, 'CA');
  await expect(field(page)).toHaveValue('Chưa mở ca');
  await field(page).click();
  await expect(dialog(page)).toContainText('Mở ca');
  await expect(dialog(page).getByLabel('Tiền đầu ca')).toHaveValue('0');
  await dialog(page).getByLabel('Tiền đầu ca').fill('500000');
  await dialog(page).getByRole('button', { name: 'Mở ca', exact: true }).dblclick();
  await expect(dialog(page)).toHaveCount(0);
  await expect(field(page)).toHaveValue(/^(Sáng|Chiều)$/);
  expect(await ca('CA')).toMatchObject([{ status: 'open', opening: '500000.00' }]);

  await goShift(page);
  await expect(page.getByTestId('shift-methods')).toHaveText('Chưa có đơn trong ca.');
  await expect(stat(page, 'debt')).toHaveCount(0);
  // hai đơn thu đủ, một đơn ghi nợ, một phiếu trả tiền mặt
  const post = await client(request);
  const [sua, khan] = await Promise.all([HANG.sua, HANG.khan].map((x) => itemId(x.sku)));
  const sell = (item: string, unit: string, rest: object) => post('/api/v1/kiot/ban-hang', { quay: 'CA', lines: [{ line_key: 'a', item_id: item, unit, qty: '1' }], ...rest });
  const a = await sell(khan!, 'Gói', { payments: [{ method: 'TM', amount: '35000', tendered: '50000' }] });
  await sell(sua!, 'Lon', { payments: [{ method: 'TM', amount: '230000' }, { method: 'CK', amount: '200000' }] });
  await sell(sua!, 'Lon', { payments: [{ method: 'TM', amount: '130000' }], debt: '300000', partner_code: KHACH.code });
  await post('/api/v1/kiot/tra-hang', { quay: 'CA', sale_no: a.sale_no, lines: [{ line_key: 'a', qty: '1' }], reason: 'Hàng lỗi', refund_method: 'TM' });
  await page.reload();
  await expect(page.locator('.ks-shift')).toContainText(/Ca mở lúc .*Thu ngân: Lan/);
  for (const [id, v] of [['orders', '3'], ['revenue', '895.000'], ['opening', '500.000'], ['cash', '395.000'], ['refunds', '35.000'], ['debt', '300.000'], ['expected', '860.000']] as const) await expect(stat(page, id)).toHaveText(v);
  await expect(page.locator('.ks-stats')).toContainText('Tiền mặt hoàn (1 phiếu)');
  await expect(page.locator('.ks-stats')).toContainText('Ghi nợ (1 đơn)');
  await expect(page.getByTestId('shift-methods').locator('li')).toHaveText([/Tiền mặt\s*395\.000/, /Chuyển khoản\s*200\.000/]);

  // chưa đếm thì không chốt được
  await expect(page.getByTestId('shift-diff')).toHaveText('Chưa đếm két');
  await btn(page, 'Chốt ca').click();
  await expect(page.getByRole('alert')).toContainText('két trống thì ghi 0 ở Tiền lẻ khác');
  expect(await ca('CA')).toMatchObject([{ status: 'open' }]);
  await expect(btn(page, 'Excel tồn kho')).toBeEnabled(); // trước khi chốt cũng xuất được
  await sheets(page, '500.000').fill('1');
  await expect(page.getByTestId('shift-diff')).toHaveText('Thiếu 360.000');
  await expect(page.getByRole('alert')).toHaveCount(0); // gõ tiếp thì câu nhắc cũ mất
  await sheets(page, '200.000').fill('2');
  await expect(page.getByTestId('shift-counted')).toHaveText('900.000');
  await expect(page.getByTestId('shift-diff')).toHaveText('Thừa 40.000');
  await sheets(page, '200.000').fill('1');
  await sheets(page, '100.000').fill('1');
  await sheets(page, '50.000').fill('1');
  await page.getByLabel('Tiền lẻ khác').fill('10000');
  await expect(page.getByTestId('shift-diff')).toHaveText('Khớp két');
  await page.getByLabel('Tiền lẻ khác').fill('9500');
  await expect(page.getByTestId('shift-diff')).toHaveText('Thiếu 500');
  await page.getByLabel('Ghi chú', { exact: true }).fill('thối thiếu tiền lẻ');
  await btn(page, 'Chốt ca').dblclick();
  await expect(page.getByTestId('shift-done')).toContainText(/Đã chốt ca lúc .*Thiếu 500.*Ghi chú: thối thiếu tiền lẻ/);
  expect(await ca('CA')).toEqual([{ status: 'closed', opening: '500000.00', counted: '859500.00', expected: '860000.00', diff: '-500.00', note: 'thối thiếu tiền lẻ', forced: 'false', other: expect.stringMatching(/^9500/),
    count: [{ denom: 500000, qty: 1 }, { denom: 200000, qty: 1 }, { denom: 100000, qty: 1 }, { denom: 50000, qty: 1 }] }]);

  // [2026-12-28 06:24 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — Excel tồn kho cuối ca: đúng số tồn của kho quầy lúc bấm
  const [stock] = await Promise.all([page.waitForEvent('download'), btn(page, 'Excel tồn kho').click()]);
  expect(stock.suggestedFilename()).toMatch(/^ton-kho-cuoi-ca-KE2E-\d{12}\.xls$/);
  const sheet = readFileSync((await stock.path())!, 'utf8').replace(/<[^>]+>/g, '|');
  const [left] = await query("SELECT b.qty_base::float::text AS qty FROM kiot_stock_balance b WHERE b.kho = 'KE2E' AND b.item_id = $1", [khan]);
  for (const s of ['TỒN KHO CUỐI CA', 'Người xuất: Lan', HANG.khan.sku, 'TỔNG CỘNG', String(left!.qty)]) expect(sheet).toContain(s);

  await btn(page, 'In phiếu chốt ca').click();
  await expect.poll(() => printed.length).toBe(1);
  for (const s of ['PHIẾU CHỐT CA', 'Lan', '895.000', '860.000', '859.500', '-500', '500.000 × 1', 'Tiền lẻ khác', 'Thu ngân ký', 'Quản lý ký']) expect(printed[0]!.text).toContain(s);

  await btn(page, 'Mở ca mới').click();
  await page.getByLabel('Tiền đầu ca').fill('100000');
  await btn(page, 'Mở ca').click();
  await expect(stat(page, 'opening')).toHaveText('100.000');
  await expect(stat(page, 'orders')).toHaveText('0');
  expect(await ca('CA')).toMatchObject([{ status: 'closed' }, { status: 'open', opening: '100000.00' }]);
});

test('còn việc dở: đơn chờ QR phát sinh lúc đang đếm thì bị chặn, giữ số đã đếm, vẫn chốt phải có lý do; hoá đơn giữ chỉ nhắc', async ({ page, request }) => {
  await open(page, 'CADO');
  await field(page).click();
  await dialog(page).getByRole('button', { name: 'Mở ca', exact: true }).click();
  await expect(field(page)).toHaveValue(/^(Sáng|Chiều)$/);
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await field(page).click();
  await expect(page.getByTestId('shift-carry')).toContainText('Còn 1 hoá đơn đang giữ trên máy này');
  await expect(page.getByTestId('shift-blockers')).toHaveCount(0);
  await page.getByLabel('Tiền lẻ khác').fill('0');
  const post = await client(request);
  const cho = await post('/api/v1/kiot/ban-hang', { quay: 'CADO', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '1' }], payments: [{ method: 'QR', amount: '35000' }], qr_wait: true });
  await dialog(page).getByRole('button', { name: 'Chốt ca', exact: true }).click();
  await expect(page.getByTestId('shift-blockers')).toContainText('Còn 1 việc chưa xong trong ca:');
  await expect(page.getByTestId('shift-blockers')).toContainText(cho.sale_no!);
  await expect(page.getByLabel('Tiền lẻ khác')).toHaveValue('0');
  await btn(page, 'Vẫn chốt ca').click();
  await expect(page.getByRole('alert').filter({ hasText: 'ghi lý do vẫn chốt' })).toBeVisible();
  expect(await ca('CADO')).toMatchObject([{ status: 'open' }]);
  await page.getByLabel('Lý do vẫn chốt (bắt buộc)').fill('khách hẹn chuyển tối nay');
  await btn(page, 'Vẫn chốt ca').click();
  await expect(page.getByTestId('shift-done')).toContainText('Khớp két. Chốt khi còn việc dở: khách hẹn chuyển tối nay');
  expect(await ca('CADO')).toMatchObject([{ status: 'closed', forced: 'true', note: 'khách hẹn chuyển tối nay' }]);
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await expect(field(page)).toHaveValue('Chưa mở ca');
  await expect(row(page, HANG.khan.name)).toHaveCount(1); // hoá đơn đang giữ còn nguyên
});

test('máy chủ báo lệch bảng đếm thì ca vẫn mở; mất phản hồi lúc chốt rồi bấm lại vẫn một biên bản', async ({ page }) => {
  await open(page, 'CALECH');
  await goShift(page);
  await btn(page, 'Mở ca').click();
  await sheets(page, '10.000').fill('3');
  const keys: string[] = [];
  let step = 0;
  await page.route('**/api/v1/kiot/ca/chot', async (r) => {
    keys.push(r.request().headers()['idempotency-key'] ?? '');
    step++;
    if (step === 1) return r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), counted_cash: '31000' }) }); // số gửi đi bị lệch trên đường
    if (step === 2) { await r.fetch(); return r.abort('connectionreset'); } // máy chủ đã chốt, trả lời không về
    return r.continue();
  });
  await btn(page, 'Chốt ca').click();
  await expect(page.getByRole('alert')).toContainText('mệnh giá');
  expect(await ca('CALECH')).toMatchObject([{ status: 'open' }]);
  await btn(page, 'Chốt ca').click();
  await expect(page.getByRole('alert')).toContainText('mạng');
  expect(await ca('CALECH')).toMatchObject([{ status: 'closed' }]);
  await btn(page, 'Chốt ca').click();
  await expect(page.getByTestId('shift-done')).toContainText('Thừa 30.000');
  expect(new Set(keys).size).toBe(1);
  expect(await ca('CALECH')).toMatchObject([{ status: 'closed', counted: '30000.00', diff: '30000.00' }]);
});

test('cửa hàng bắt buộc mở ca: vào màn bán được nhắc một lần, chưa mở thì không thu tiền, giỏ còn nguyên, mở xong bán được; ca bị chốt ở máy khác thì máy chủ từ chối và hộp Mở ca bật lên; đơn chưa rõ kết quả phải có lý do mới chốt', async ({ page }) => {
  const rule = (v: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,require_shift}', to_jsonb($1::text)) WHERE code = 'e2e'`, [v]);
  await rule('on');
  try {
    await signIn(page);
    await page.route('**/api/v1/kiot/ca?*', (r) => r.abort());
    await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('CABUOC');
    await scan(page, HANG.khan.barcode);
    await expect(btn(page, 'Thanh toán')).toBeDisabled();
    await expect(page.getByText('Chưa tải xong thông tin ca bán')).toBeVisible();
    await page.unroute('**/api/v1/kiot/ca?*');
    const mo = dialog(page).getByLabel('Tiền đầu ca'); // tự hỏi lại, biết chưa có ca thì nhắc
    await expect(mo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Chưa mở ca bán hàng', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Đơn hàng' }).click();
    await page.getByRole('link', { name: 'Bán hàng', exact: true }).click();
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
    await expect(dialog(page)).toHaveCount(0); // chỉ nhắc một lần
    const sell = async () => { await page.keyboard.press('F7'); await expect(confirm(page)).toBeEnabled(); await page.keyboard.press('Enter'); };
    await expect(page.getByTestId('total')).toContainText('35.000');
    await page.keyboard.press('F7');
    await expect(mo).toBeVisible();
    await expect(confirm(page)).toHaveCount(0);
    const openShift = async () => { await dialog(page).getByRole('button', { name: 'Mở ca', exact: true }).click(); await expect(dialog(page)).toHaveCount(0); };
    await openShift();
    await query("UPDATE kiot_ca SET status = 'closed', closed_at = now() WHERE quay_id = (SELECT id FROM kiot_quay WHERE code = 'CABUOC')"); // máy khác vừa chốt
    await sell();
    await expect(mo).toBeVisible();
    await openShift();
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
    const net = await loseReplies(page, 99);
    await sell();
    await expect.poll(() => net.processed).toBeGreaterThan(0);
    await goShift(page);
    await expect(page.getByTestId('shift-unsure')).toContainText('Còn 1 đơn đã gửi mà chưa rõ kết quả (tổng 35.000)');
    await page.getByLabel('Tiền lẻ khác').fill('0');
    await btn(page, 'Vẫn chốt ca').click();
    await expect(page.getByRole('alert').filter({ hasText: 'ghi lý do vẫn chốt' })).toBeVisible();
    expect(await ca('CABUOC')).toMatchObject([{ status: 'closed' }, { status: 'open' }]);
  } finally { await rule('off'); }
});
