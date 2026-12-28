// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU-2 — E2E các mục màn bán đối chiếu với OpenPOS: đang tải giỏ, mất mạng khi tìm hàng, khung khuyến mãi không chặn màn, tab ghim Chính sách bán hàng, ngày bán theo giờ Việt Nam.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, client, confirm, itemId, open, receipt, row, scan, search } from './mau';

const pay = (p: Page) => p.getByRole('button', { name: 'Thanh toán', exact: true });
const total = (p: Page) => p.getByTestId('total');

test('giỏ chưa đọc xong thì chưa có nút Thanh toán và phím tắt không làm gì; đọc xong thì giỏ cũ trở lại, bán được', async ({ page }) => {
  await open(page, 'DOICHIEU2');
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toHaveText('35.000');
  // Lần tải sau: kho lưu trên máy chỉ mở khi được cho phép
  await page.addInitScript(() => {
    const real = IDBFactory.prototype.open, wait: (() => void)[] = [];
    (window as unknown as { choMo: () => void }).choMo = () => wait.splice(0).forEach((f) => f());
    IDBFactory.prototype.open = function (...a) {
      const r = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null, error: null } as unknown as IDBOpenDBRequest;
      wait.push(() => { const q = real.apply(this, a); q.onupgradeneeded = (e) => { Object.assign(r, { result: q.result }); r.onupgradeneeded?.call(r, e); }; q.onsuccess = (e) => { Object.assign(r, { result: q.result }); r.onsuccess?.call(r, e); }; });
      return r;
    };
  });
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('DOICHIEU2');
  await expect(page.getByText('Đang tải').filter({ visible: true }).first()).toBeVisible();
  await page.keyboard.press('F7');
  await expect(pay(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { choMo: () => void }).choMo());
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
});

test('mất mạng khi tìm hàng: báo lỗi, không có gì vào giỏ, không thanh toán được; có mạng lại thì quét được', async ({ page }) => {
  await open(page, 'DOICHIEU2');
  await page.route('**/api/v1/kiot/**', (r) => r.abort('internetdisconnected'));
  await scan(page, HANG.khan.barcode);
  await expect(page.locator('.ks-search').getByRole('alert')).toContainText('Mất kết nối máy chủ');
  await expect(row(page, HANG.khan.name)).toHaveCount(0);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toHaveCount(0);
  await expect(pay(page)).toBeDisabled();
  await page.unroute('**/api/v1/kiot/**');
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
});

test('khung Khuyến mãi mở thì vẫn quét hàng, sửa giỏ được; bấm ra ngoài không đóng, bấm lại nút mới đóng', async ({ page, request }) => {
  const id = await itemId(HANG_RIENG.HANMUC_1.sku), post = await client(request);
  const p = await post('/api/v1/kiot/khuyen-mai', { code: 'DCKHUNG', name: 'Giảm trong khung', kind: 'percent', active: true, allow_stack: false, rules: [{ type: 'percent', item_id: id, pct: '10' }] });
  try {
    await open(page, 'DOICHIEU2');
    await scan(page, HANG_RIENG.HANMUC_1.barcode);
    await expect(total(page)).toHaveText('90.000');
    const nut = page.getByRole('button', { name: /^Khuyến mãi \(/ }), ma = page.getByRole('textbox', { name: 'Mã giảm giá' }), chon = page.getByRole('checkbox', { name: /Giảm trong khung/ });
    await nut.click();
    await expect(ma).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await chon.click();
    await expect(total(page)).toHaveText('100.000');
    await scan(page, HANG.khan.barcode); // ô tìm nằm ngoài khung
    await expect(total(page)).toHaveText('125.000'); // giỏ đổi thì máy chọn lại: 90.000 + 35.000
    await expect(ma).toBeVisible();
    await page.getByLabel('Ngày xuất').click();
    await expect(ma).toBeVisible();
    await expect(chon).toBeChecked();
    await nut.click();
    await expect(ma).toHaveCount(0);
  } finally { await post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {}); }
});

test('tab ghim Chính sách bán hàng: có sẵn khi vào màn bán, mở ra thấy chương trình đang chạy, không đóng được, quay về giỏ còn nguyên', async ({ page, request }) => {
  const post = await client(request), id = await itemId(HANG_RIENG.HANMUC_1.sku);
  const p = await post('/api/v1/kiot/khuyen-mai', { code: 'DCGHIM', name: 'Chương trình ở tab ghim', kind: 'percent', active: true, auto_apply: false, allow_stack: false, rules: [{ type: 'percent', item_id: id, pct: '15' }] });
  try {
    await open(page, 'DOICHIEU2');
    await scan(page, HANG.khan.barcode);
    await expect(total(page)).toHaveText('35.000');
    const thanh = page.getByRole('tablist', { name: 'Trang đang mở' });
    await thanh.getByRole('tab', { name: 'Chính sách bán hàng' }).click();
    const the = page.getByRole('button', { name: 'Xem chi tiết Chương trình ở tab ghim' }), chiNhanh = page.getByRole('button', { name: 'Chưa khai chi nhánh', exact: true });
    await expect(the.or(chiNhanh).first()).toBeVisible();
    if (await chiNhanh.isVisible()) await chiNhanh.click();
    await expect(the).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đóng trang Chính sách bán hàng' })).toHaveCount(0);
    await thanh.getByRole('tab', { name: 'Bán hàng', exact: true }).click();
    await expect(search(page)).toBeFocused();
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
  } finally { await post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {}); }
});

test('đơn vừa bán mang ngày bán theo giờ Việt Nam, đúng ngày đang hiện trên màn', async ({ page }) => {
  await open(page, 'DOICHIEU2');
  await scan(page, HANG.khan.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()), before = day();
  const shown = await page.getByLabel('Ngày xuất').inputValue();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  const [s] = await query("SELECT to_char(s.business_date, 'YYYY-MM-DD') AS d FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'DOICHIEU2' ORDER BY s.id DESC LIMIT 1");
  expect([before, day()]).toContain(s!.d);
  expect(shown).toContain(before.split('-').reverse().join('/'));
});
