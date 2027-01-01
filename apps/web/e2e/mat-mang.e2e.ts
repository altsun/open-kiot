// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 07:22 PM Johnny Chu - Chu Hoàng Anh] MM-5, L1-MAT-MANG-3 — tìm đơn trên màn bằng số khách cầm; hai cửa sổ cùng gửi; tiền máy tính lúc mất mạng khớp máy chủ tính lại.
// [2026-12-30 06:08 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3, MM-5, MM-6 — E2E bán khi mất mạng: IndexedDB thật của trình duyệt, API + PostgreSQL thật. Cần máy chủ của các PR #305, #308, #310, #311.
import { expect, test, type Page } from '@playwright/test';
import { paymentsOf, query, salesOf } from './csdl';
import { HANG, HANG_RIENG, client, confirm, dialog, itemId, signIn, loseReplies, open, receipt, row, scan, search } from './mau';
import { DON, congTac, dai, sanSang } from './mat-mang-mau';

// công tắc của cả cửa hàng: trả lại như cũ để ca của tệp khác chạy đúng cấu hình mặc định
test.beforeAll(async ({ request }) => { await congTac(request, true); });
test.afterAll(async ({ request }) => { await congTac(request, false); });

/** Đơn gửi bù của quầy: trạng thái duyệt và lý do; trống = máy chủ tính lại ra đúng số máy đã thu. */
const soatCua = (quay: string) => query(`SELECT m.review_status, m.reasons FROM kiot_don_mat_mang m JOIN kiot_sale s ON s.id = m.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = $1 ORDER BY s.id`, [quay]);

const soPhieu = async (page: Page) => /(HD|BL|DP)[\w-]+/.exec(await page.getByRole('dialog').innerText())![0];
const quetHai = async (page: Page) => {
  await scan(page, HANG.khan.barcode, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(page.getByTestId('total')).toContainText('70.000');
};
const thuTien = async (page: Page) => { await page.keyboard.press('F7'); await expect(confirm(page)).toBeEnabled(); await page.keyboard.press('Enter'); };

test('cắt mạng vẫn bán được; tải lại trang hàng đợi còn nguyên; có mạng gửi bù thành đúng một đơn, đúng số đã in, đúng tiền, kể cả khi mất trả lời lần đầu', async ({ page, context }) => {
  await sanSang(page, 'MATDUT');
  await context.setOffline(true);
  await quetHai(page);
  await expect(dai(page)).toHaveAttribute('data-active', 'true');
  await thuTien(page);
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('70.000');
  const so = await soPhieu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await expect(dai(page)).toContainText('1 đơn chờ gửi (70.000)');
  expect(await salesOf('MATDUT')).toEqual([]);

  await page.route(DON, (r) => r.abort('connectionreset'));
  await context.setOffline(false);
  await page.reload();
  await expect(search(page)).toBeFocused();
  await expect(dai(page)).toContainText('1 đơn chờ gửi (70.000)');
  expect(await salesOf('MATDUT')).toEqual([]);

  await page.unroute(DON);
  let mat = 0;
  await page.route(DON, async (r) => { const x = await r.fetch(); if (mat++ === 0) return r.abort('connectionreset'); return r.fulfill({ response: x }); });
  const gui = page.getByRole('button', { name: 'Gửi lại ngay', exact: true });
  await gui.click();
  await expect.poll(async () => (await salesOf('MATDUT')).length).toBe(1);
  await expect(async () => { if (await gui.isEnabled({ timeout: 500 }).catch(() => false)) await gui.click(); await expect(page.getByTestId('offline-sent')).toContainText('Đã gửi 1 đơn', { timeout: 1_000 }); }).toPass({ timeout: 30_000 });
  expect((await salesOf('MATDUT')).map((x) => [x.sale_no, Number(x.total)])).toEqual([[so, 70000]]);
  expect((await paymentsOf('MATDUT')).map((x) => [x.method, Number(x.amount)])).toEqual([['TM', 70000]]);
  expect(await soatCua('MATDUT')).toEqual([{ review_status: '', reasons: [] }]);
  await expect(dai(page)).toHaveCount(0);
  await page.reload();
  await expect(search(page)).toBeFocused();
  expect(await salesOf('MATDUT')).toHaveLength(1);
});

test('đơn đã ghi mà mất trả lời rồi mất mạng: bán dự phòng không ra đơn thứ hai, máy báo cả số đã in lẫn số máy chủ', async ({ page, context }) => {
  await sanSang(page, 'MATSO');
  await quetHai(page);
  await loseReplies(page, 99);
  await thuTien(page);
  await expect.poll(async () => (await salesOf('MATSO')).length).toBe(1);
  await context.setOffline(true);
  const du = page.getByRole('button', { name: 'Bán dự phòng', exact: true });
  await expect(du.or(receipt(page)).first()).toBeVisible({ timeout: 25_000 });
  if (await du.isVisible()) await du.click();
  await expect(receipt(page)).toBeVisible();
  const so = await soPhieu(page), [don] = await salesOf('MATSO');
  expect(so).not.toBe(don!.sale_no);
  await page.keyboard.press('Enter');
  await context.setOffline(false);
  await expect(page.getByTestId('offline-renumbered')).toContainText(`Phiếu đã in số ${so}, máy chủ ghi là ${String(don!.sale_no)}`, { timeout: 30_000 });
  expect(await salesOf('MATSO')).toHaveLength(1);
  // khách đưa phiếu: gõ số trên phiếu ở màn Đơn hàng là thấy đúng đơn
  await page.goto('/#/don-hang');
  await page.getByLabel('Lọc: Mã đơn', { exact: true }).fill(so);
  const dong = page.locator('.ks-orders tbody tr').filter({ hasText: String(don!.sale_no) });
  await expect(dong).toHaveCount(1);
  await expect(dong).toContainText(`(phiếu in ${so})`);
});

test('hai cửa sổ cùng quầy cùng gửi một đơn chờ: máy chủ ghi đúng một đơn, cả hai cửa sổ đều hết đơn chờ', async ({ page, context }) => {
  await sanSang(page, 'MATHAI');
  await context.setOffline(true);
  await quetHai(page);
  await thuTien(page);
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await context.route(DON, (r) => r.abort('connectionreset'));
  await context.setOffline(false);
  const hai = await context.newPage();
  await hai.goto('/#/ban-hang');
  await expect(hai.getByRole('combobox', { name: 'Quầy', exact: true }).or(hai.locator('input[type="password"]')).first()).toBeVisible();
  if (await hai.locator('input[type="password"]').count()) await signIn(hai);
  await expect(dai(hai)).toContainText('1 đơn chờ gửi (70.000)');
  await context.unroute(DON);
  let goi = 0; // lần máy chủ nhận; đăng nhập ở cửa sổ hai làm vé cửa sổ một cũ đi, lần 401 rồi tự làm mới vé không tính
  await context.route(DON, async (r) => { const x = await r.fetch(); if (x.ok()) goi++; await new Promise((d) => setTimeout(d, 1_500)); await r.fulfill({ response: x }); });
  const gui = (p: Page) => p.getByRole('button', { name: 'Gửi lại ngay', exact: true });
  await Promise.all([page, hai].map((p) => gui(p).click({ timeout: 25_000 }).catch(() => undefined))); // nhịp tự gửi có thể đã gửi trước khi bấm kịp
  await expect(dai(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(dai(hai)).toHaveCount(0, { timeout: 30_000 });
  expect(goi).toBe(1);
  expect((await salesOf('MATHAI')).map((x) => Number(x.total))).toEqual([70000]);
});

test('khuyến mại và làm tròn tính trên máy lúc mất mạng khớp máy chủ tính lại: đơn vào thẳng, không phải chờ duyệt', async ({ page, context, request }) => {
  const post = await client(request), sp = HANG_RIENG.MATKM;
  const km = await post('/api/v1/kiot/khuyen-mai', { code: 'MATKM7', name: 'Găng tay giảm 7%', kind: 'percent', rules: [{ type: 'percent', item_id: await itemId(sp.sku), pct: '7' }], active: true, allow_stack: false });
  try {
    await sanSang(page, 'MATKM');
    await context.setOffline(true);
    await scan(page, sp.barcode, sp.barcode, sp.barcode);
    const tong = page.getByTestId('total');
    await expect(row(page, sp.name)).toContainText('KM −');
    await expect(row(page, sp.name).locator('.ks-qty input')).toHaveValue('3');
    await expect(tong).toHaveText('92.999'); // đủ ba món đã tính lại: 3 × 33.333 giảm 7%
    const so = Number((await tong.innerText()).replace(/\D/g, ''));
    expect(so).toBeLessThan(99_999);
    await page.keyboard.press('F7');
    const tiep = dialog(page).getByRole('button', { name: 'Tiến hành thanh toán' });
    await expect(tiep.or(confirm(page)).first()).toBeVisible();
    if (await tiep.isVisible()) await tiep.click(); // Enter trong nửa giây đầu bị bỏ qua theo thiết kế, khuyen-mai.e2e.ts đã kiểm
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await context.setOffline(false);
    await expect.poll(async () => (await salesOf('MATKM')).map((x) => Number(x.total)), { timeout: 30_000 }).toEqual([so]);
    expect(await soatCua('MATKM')).toEqual([{ review_status: '', reasons: [] }]);
  } finally { await post(`/api/v1/kiot/khuyen-mai/${km.id}/luu-tru`, {}); }
});

test('máy đổi quầy: đơn mất mạng của quầy cũ hiện trên dải và gửi về đúng quầy cũ', async ({ page, context }) => {
  await sanSang(page, 'MATDOIA');
  await context.setOffline(true);
  await quetHai(page);
  await thuTien(page);
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.route(DON, (r) => r.abort('connectionreset'));
  await context.setOffline(false);
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('MATDOIB');
  const cu = page.locator('[data-testid="offline-other"][data-quay="MATDOIA"]');
  await expect(cu).toContainText('Còn 1 đơn của quầy MATDOIA (70.000)');
  await page.unroute(DON);
  await expect(async () => { const g = page.getByRole('button', { name: 'Gửi lại ngay', exact: true }); if (await g.isEnabled({ timeout: 500 }).catch(() => false)) await g.click(); await expect(cu).toHaveCount(0, { timeout: 1_000 }); }).toPass({ timeout: 30_000 });
  expect([(await salesOf('MATDOIA')).map((x) => Number(x.total)), await salesOf('MATDOIB')]).toEqual([[70000], []]);
});

test('trình duyệt không mở được IndexedDB: màn bán có mạng vẫn bán bình thường', async ({ page }) => {
  await page.addInitScript(() => { indexedDB.open = () => { throw new DOMException('bị chặn', 'SecurityError'); }; });
  await open(page, 'MATDOIB');
  const truoc = (await salesOf('MATDOIB')).length;
  await quetHai(page);
  await thuTien(page);
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('70.000');
  expect(await salesOf('MATDOIB')).toHaveLength(truoc + 1);
  await expect(dai(page)).toHaveCount(0);
});
