// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:26 AM Johnny Chu - Chu Hoàng Anh] L1-HAN-MUC — E2E: chương trình hết hạn mức số lượng ở màn bán, trên API + PostgreSQL thật.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG_RIENG, client, confirm, dialog, itemId, open, receipt, scan, spyPrint } from './mau';

const A = HANG_RIENG.HANMUC_1, B = HANG_RIENG.HANMUC_2, C = HANG_RIENG.HANMUC_3;
const total = (p: Page) => p.getByTestId('total'), nhac = (p: Page) => p.getByTestId('promo-limit');
/** Bấm thu tiền mặt, xem xong bảng khuyến mại nếu máy đòi. */
const thu = async (p: Page) => {
  await p.keyboard.press('F7');
  const tiep = dialog(p).getByRole('button', { name: 'Tiến hành thanh toán' });
  await expect(tiep.or(confirm(p))).toBeVisible();
  if (await tiep.isVisible()) await tiep.click();
  await expect(confirm(p)).toBeEnabled();
};
let xong: (() => Promise<unknown>)[] = [];
test.afterEach(async () => { for (const f of xong) await f(); xong = []; });
async function km(request: APIRequestContext, body: object) {
  const post = await client(request), p = await post('/api/v1/kiot/khuyen-mai', { active: true, allow_stack: false, ...body });
  xong.push(() => post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {}));
  return post;
}

test('hàng được giảm hết hạn mức: báo còn giảm bao nhiêu, phần dư bán giá thường; quầy khác lấy mất phần cuối lúc hộp tiền đang mở thì đơn không tạo, tính lại, nói rõ chương trình', async ({ page, request }) => {
  const id = await itemId(A.sku);
  const post = await km(request, { code: 'HMGIAM', name: 'Áo mưa giảm 10%', kind: 'percent', rules: [{ type: 'percent', item_id: id, pct: '10' }], options: { limits: { discount_qty: { total: '3' } } } });
  const banNoi = async (qty: string, amount: string) => {
    const lines = [{ line_key: '1', item_id: id, qty }], g = await post('/api/v1/kiot/ban-hang/bao-gia', { quay: 'HANMUCB', lines, promo: {} });
    expect(g.totals.total).toBe(amount);
    await post('/api/v1/kiot/ban-hang', { quay: 'HANMUCB', lines, payments: [{ method: 'TM', amount }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } });
  };
  await open(page, 'HANMUC');
  await scan(page, A.barcode, A.barcode, A.barcode);
  await expect(total(page)).toHaveText('270.000');
  await expect(nhac(page)).toHaveCount(0);
  await scan(page, A.barcode);
  await expect(total(page)).toHaveText('370.000');
  await expect(nhac(page)).toHaveText('Chương trình HMGIAM hết hạn mức, còn giảm 3 sản phẩm (phần còn lại giá thường).');

  await thu(page);
  await banNoi('2', '180000');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Khuyến mãi vừa thay đổi' })).toContainText('Đơn chưa được tạo');
  await expect(nhac(page)).toHaveText('Chương trình HMGIAM hết hạn mức, còn giảm 1 sản phẩm (phần còn lại giá thường).');
  await expect(total(page)).toHaveText('390.000');

  await thu(page);
  await banNoi('1', '90000');
  await page.keyboard.press('Enter');
  await expect(nhac(page)).toHaveText('Chương trình HMGIAM hết hạn mức, không áp cho đơn này.');
  await expect(total(page)).toHaveText('400.000');
  await thu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await query("SELECT s.total::int AS total FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'HANMUC'")).toEqual([{ total: 400000 }]);
});

test('quà hết hạn mức: dòng quà hạ về phần còn lại và nói lý do; đơn lưu đúng số quà thật tặng', async ({ page, request }) => {
  await km(request, { code: 'HMQUA', name: 'Mua ô tặng ủng', kind: 'buy_get', rules: [{ type: 'buy_get', buy: [{ item_id: await itemId(B.sku), qty: '1' }], gifts: [{ item_id: await itemId(C.sku), qty: 1 }] }], options: { limits: { gift: { total: '1' } } } });
  await open(page, 'HANMUC');
  await scan(page, B.barcode, B.barcode, B.barcode);
  await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
  await page.getByRole('checkbox', { name: /Mua ô tặng ủng/ }).click();
  await expect(page.getByTestId('promo-gift')).toContainText('Hết hạn mức chương trình, còn tặng 1/3');
  await expect(nhac(page)).toHaveText('Chương trình HMQUA hết hạn mức, còn tặng 1.');
  await thu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await query("SELECT l.unit_qty::int AS sl FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'HANMUC' AND l.is_gift")).toEqual([{ sl: 1 }]);
});

test('combo hết hạn mức: giữ trọn một bộ, bill in một bộ, món dư in dòng thường', async ({ page, request }) => {
  await km(request, { code: 'HMBO', name: 'Bộ đi mưa', kind: 'bundle_combo', options: { limits: { discount_qty: { total: '3' } } },
    rules: [{ type: 'bundle', code: 'B1', name: 'Bộ ô ủng', items: [{ item_id: await itemId(B.sku), qty: '1' }, { item_id: await itemId(C.sku), qty: '1' }], price: '90000' }] });
  const printed = await spyPrint(page);
  await open(page, 'HANMUC');
  await scan(page, B.barcode, B.barcode, C.barcode, C.barcode);
  await expect(total(page)).toHaveText('190.000'); // một bộ 90.000 và một đôi lẻ 100.000
  await expect(nhac(page)).toContainText('Chương trình HMBO hết hạn mức');
  await thu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text).toContain('Bộ ô ủng');
  expect(printed[0]!.text).toContain('Giá lẻ 100.000 - giảm 10.000'); // đúng một bộ; hai bộ là 200.000 - 20.000
  expect(printed[0]!.text).not.toContain('× 2');
});

test('chương trình hết lượt ở cửa hàng: báo rõ đã dùng bao nhiêu, F7 không mở hộp tiền; lượt cuối vừa bị quầy khác lấy lúc hộp tiền đang mở thì đơn không tạo; bỏ chương trình rồi bán được', async ({ page, request }) => {
  const id = await itemId(A.sku), het = page.getByTestId('promo-spent');
  const post = await km(request, { code: 'HMLUOT', name: 'Áo mưa giảm có lượt', kind: 'percent', rules: [{ type: 'percent', item_id: id, pct: '10' }], options: { limits: { uses: { per_shop: 1 } } } });
  await open(page, 'HANMUC');
  await scan(page, A.barcode);
  await expect(total(page)).toHaveText('90.000');
  await expect(het).toHaveCount(0);
  await thu(page);
  const lines = [{ line_key: '1', item_id: id, qty: '1' }], g = await post('/api/v1/kiot/ban-hang/bao-gia', { quay: 'HANMUC', lines, promo: {} });
  await post('/api/v1/kiot/ban-hang', { quay: 'HANMUC', lines, payments: [{ method: 'TM', amount: '90000' }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } });
  const dem = async () => Number((await query("SELECT count(*)::int AS n FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'HANMUC'"))[0]!.n), truoc = await dem();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Khuyến mại HMLUOT đã hết lượt ở cửa hàng (đã dùng 1/1)' }).first()).toBeVisible();
  await expect(het).toHaveText('Khuyến mại HMLUOT đã hết lượt ở cửa hàng (đã dùng 1/1). Bỏ khuyến mại đó khỏi đơn hoặc chọn khuyến mại khác rồi thanh toán lại.');
  await expect(confirm(page)).toHaveCount(0);
  await page.keyboard.press('F7');
  await expect(het).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  expect(await dem()).toBe(truoc);

  await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
  await page.getByRole('checkbox', { name: /Áo mưa giảm có lượt/ }).click();
  await expect(total(page)).toHaveText('100.000');
  await expect(het).toHaveCount(0);
  await thu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await dem()).toBe(truoc + 1);
});
