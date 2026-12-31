// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — E2E màn duyệt đơn bán lúc mất mạng trên API + PostgreSQL thật: ai thấy, ai duyệt được, đơn sang Kế toán đúng một lần, người khác vừa duyệt, mất trả lời, bấm hai lần, vai kế toán, ca đã chốt.
import { expect, test, type Page } from '@playwright/test';
import { dialog, open, signIn } from './mau';
import { approve, at, CHU, don, dung, events, KT, LAN, offline, P, QL, QL2, queued, row, status, token } from './duyet-mat-mang-mau';

const menu = (p: Page) => p.getByRole('navigation', { name: 'Màn hình' }).getByRole('link', { name: /Duyệt đơn mất mạng/ });

test.beforeAll(({ request }) => dung(request, false));
test.afterAll(don);

test('công tắc bán khi mất mạng mặc định tắt; bật ở Thiết lập kèm lý do', async ({ page }) => {
  await signIn(page, CHU);
  await expect(page.getByRole('navigation', { name: 'Màn hình' })).toBeVisible();
  await page.goto('/#/thiet-lap/ban-mat-mang');
  const on = page.getByRole('radio', { name: /Bật: cho bán khi mất mạng/ });
  await expect(page.getByRole('radio', { name: /Tắt: mất mạng thì quầy dừng bán/ })).toBeChecked();
  await on.check();
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await page.getByRole('region', { name: 'Bán khi mất mạng' }).getByRole('textbox').fill('mạng chi nhánh hay rớt');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  await page.reload();
  await expect(on).toBeChecked();
  await page.screenshot({ path: 'output/e2e/duyet-mm-cong-tac.png' });
});

test('đơn lệch giá: thu ngân không thấy mục; cửa hàng trưởng khác duyệt, bấm hai lần vẫn sang Kế toán đúng một lần', async ({ page, request, browser }) => {
  const s = await offline(request, LAN), just = await offline(request, LAN, { just: true });
  expect([s.review_status, just.review_status, await events(s.sale_id), await events(just.sale_id)]).toEqual(['pending', '', 0, 1]);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, LAN);
  await expect(other.getByRole('link', { name: 'Đơn hàng' })).toBeVisible();
  await expect(menu(other)).toHaveCount(0);
  await other.close();

  await open(page, 'DMMA', QL);
  await expect(menu(page).getByTestId('om-menu-count')).toHaveText(/^\d+$/);
  const before = Number(await menu(page).getByTestId('om-menu-count').textContent());
  await menu(page).click();
  await expect(page.getByTestId('om-pending')).toContainText('đơn đang chờ duyệt');
  const x = row(page, s.sale_no);
  for (const w of ['Phiếu khách cầm', 'DMMA', 'CNMMA', 'Lan', '30.000', '35.000', '-5.000', 'Giá khác bảng giá', 'Tiền thu khác tổng tính lại', 'Chờ duyệt']) await expect(x).toContainText(w);
  await expect(row(page, just.sale_no)).toHaveCount(0);
  await x.getByRole('button', { name: /Xem và duyệt/ }).click();
  await expect(page.getByTestId('om-gap')).toHaveText(/Thu ít hơn 5\.000/);
  await expect(dialog(page)).toContainText('Duyệt xong đơn mới được gửi sang Kế toán');
  await expect(dialog(page)).toContainText('Không có nút từ chối vì khách đã cầm hàng');
  await expect(dialog(page).getByRole('button', { name: /từ chối/i })).toHaveCount(0);
  await dialog(page).getByLabel(/Ghi chú duyệt/).fill('đã hỏi Lan');
  let sent = 0; page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/don/duyet')) sent++; });
  await approve(page).dblclick();
  await expect(page.getByTestId('om-done')).toContainText(`Đã duyệt đơn ${s.sale_no}`);
  await expect(x).toHaveCount(0);
  expect([sent, await status(s.sale_id), await events(s.sale_id)]).toEqual([1, 'approved', 1]);
  await expect.poll(() => queued(s.sale_id), { timeout: 20_000 }).toBe(1);
  if (before > 1) await expect(menu(page).getByTestId('om-menu-count')).toHaveText(String(before - 1)); else await expect(menu(page).getByTestId('om-menu-count')).toHaveCount(0);

  await page.getByLabel('Trạng thái').selectOption('approved');
  await expect(x).toContainText('Quản lý'); await expect(x).toContainText('đã hỏi Lan');
  await page.getByLabel('Trạng thái').selectOption('all');
  await expect(row(page, just.sale_no)).toContainText('Khớp, không cần duyệt');
  await page.reload(); // bộ lọc nằm trên địa chỉ
  await expect(page.getByLabel('Trạng thái')).toHaveValue('all');
  await page.getByLabel('Tìm đơn').fill(s.sale_no); await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid="om-table"] tbody tr')).toHaveCount(1);
  await page.getByLabel('Chi nhánh').selectOption('CNMMB');
  await expect(page.getByText('Không có đơn nào khớp bộ lọc')).toBeVisible();
});

test('người bán là cửa hàng trưởng: nút khoá và nói rõ ai duyệt được; máy chủ vẫn chặn nếu màn đang cũ', async ({ page, request }) => {
  const s = await offline(request, QL);
  await at(page, QL);
  await expect(row(page, s.sale_no)).toContainText('Đơn của bạn');
  await row(page, s.sale_no).getByRole('button', { name: /Xem đơn/ }).click();
  await expect(page.getByTestId('om-stop')).toContainText('Nhờ cửa hàng trưởng khác hoặc kế toán duyệt');
  await expect(approve(page)).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  // màn cũ còn tưởng duyệt được
  await page.route('**/ban-mat-mang/don?**', async (r) => { const got = await r.fetch(), b = await got.json(); for (const i of b.data.items) i.can_approve = i.review_status === 'pending'; await r.fulfill({ response: got, json: b }); });
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await row(page, s.sale_no).getByRole('button', { name: /Xem và duyệt/ }).click();
  await approve(page).click();
  await expect(dialog(page).getByRole('alert')).toContainText('Bạn là người bán đơn này');
  await expect(approve(page)).toBeDisabled();
  expect([await status(s.sale_id), await events(s.sale_id)]).toEqual(['pending', 0]);
});

test('vai kế toán: vào thẳng màn duyệt, không kẹt ở bước chọn quầy, duyệt được; các màn khác mở ra không vỡ', async ({ page, request }) => {
  test.setTimeout(120_000);
  const s = await offline(request, LAN), crashed: string[] = [];
  page.on('pageerror', (e) => crashed.push(e.message));
  await signIn(page, KT);
  await expect(page).toHaveURL(/#\/duyet-mat-mang$/);
  await expect(page.getByRole('heading', { name: 'Duyệt đơn mất mạng' })).toBeVisible();
  await row(page, s.sale_no).getByRole('button', { name: /Xem và duyệt/ }).click();
  await approve(page).click();
  await expect(page.getByTestId('om-done')).toContainText(s.sale_no);
  expect([await status(s.sale_id), await events(s.sale_id)]).toEqual(['approved', 1]);
  await expect.poll(() => queued(s.sale_id), { timeout: 20_000 }).toBe(1);
  const hrefs = await page.getByRole('navigation', { name: 'Màn hình' }).getByRole('link').evaluateAll((a) => a.map((x) => x.getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThan(10);
  for (const h of hrefs) {
    await page.goto(`/${h}`);
    await expect(page.getByRole('navigation', { name: 'Màn hình' }).filter({ visible: true })).toBeVisible();
    await page.waitForTimeout(400);
    await expect(page.locator('.kiot-crash'), h).toHaveCount(0);
  }
  expect(crashed).toEqual([]);
});

test('người khác vừa duyệt, và mất trả lời khi đang duyệt: báo rõ, bấm lại không gửi Kế toán hai lần', async ({ page, request }) => {
  const [a, b] = [await offline(request, LAN), await offline(request, LAN)];
  await at(page, QL2);
  await row(page, a.sale_no).getByRole('button', { name: /Xem và duyệt/ }).click();
  await expect(approve(page)).toBeEnabled();
  const kt = await token(request, KT);
  expect((await request.post(`${P}/don/duyet`, { data: { sale_id: a.sale_id, note: 'kế toán xem' }, headers: { authorization: `Bearer ${kt}`, 'idempotency-key': `e2e-kt-duyet-${Date.now()}` } })).ok()).toBe(true);
  await approve(page).click();
  await expect(page.getByTestId('om-done')).toContainText('đã được Kế toán duyệt trước đó');
  expect(await events(a.sale_id)).toBe(1);

  let cut = true;
  await page.route('**/ban-mat-mang/don/duyet', async (r) => { if (!cut) return r.continue(); cut = false; await r.fetch(); await r.abort('connectionreset'); });
  await row(page, b.sale_no).getByRole('button', { name: /Xem và duyệt/ }).click();
  await approve(page).click();
  await expect(dialog(page).getByRole('alert')).toContainText('chưa rõ đơn đã duyệt chưa');
  await dialog(page).getByRole('button', { name: 'Duyệt lại' }).click();
  await expect(page.getByTestId('om-done')).toContainText(`Đã duyệt đơn ${b.sale_no}`);
  expect([await status(b.sale_id), await events(b.sale_id)]).toEqual(['approved', 1]);
  await expect.poll(async () => [await queued(a.sale_id), await queued(b.sale_id)], { timeout: 20_000 }).toEqual([1, 1]);
});
