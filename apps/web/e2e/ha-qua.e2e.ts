// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:39 AM Johnny Chu - Chu Hoàng Anh] L1-LY-DO-QUA — hạ quà chương trình ở màn bán: phải có lý do, đơn lưu số tặng thiếu, giỏ cũ thiếu lý do thì không mở thanh toán.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG_RIENG, client, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

const { HAQUA_1: GHE, HAQUA_2: GAC } = HANG_RIENG;
const qua = (page: Page) => page.getByTestId('promo-gift');
const lyDo = (page: Page) => page.getByRole('dialog', { name: `Hạ quà: ${GAC.name}` });

/** Hai ghế được tặng bốn gạc, đã chọn quà. */
async function hoaDon(page: Page) {
  await open(page, 'HAQUA');
  await scan(page, GHE.barcode, GHE.barcode);
  await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
  await page.getByRole('checkbox', { name: /Mua ghế tặng gạc/ }).click();
  await expect(qua(page)).toContainText('Mua ghế tặng gạc');
}
const go = async (page: Page, so: string) => { const o = page.getByLabel(`Số lượng quà ${GAC.name}`); await o.fill(so); await o.press('Enter'); };

let cat = async () => {};
test.afterAll(() => cat());
test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  const post = await client(request);
  const p = await post('/api/v1/kiot/khuyen-mai', { code: 'HAQUA', name: 'Mua ghế tặng gạc', kind: 'buy_get', active: true, rules: [{ type: 'buy_get', buy: [{ item_id: await itemId(GHE.sku), qty: '1' }], gifts: [{ item_id: await itemId(GAC.sku), qty: 2 }] }] });
  cat = async () => { await post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {}); await request.dispose(); };
});

test('hạ quà về 0 phải ghi lý do; nâng đủ mức thì bỏ lý do; đơn lưu mức cho, số tặng, lý do và chi tiết đơn hiện lại', async ({ page }) => {
  await hoaDon(page);
  await go(page, '1');
  await lyDo(page).getByRole('textbox').fill('Quầy còn một chiếc');
  await lyDo(page).getByRole('button', { name: 'Hạ quà' }).click();
  await expect(qua(page)).toContainText('Đã hạ 1/4 — Quầy còn một chiếc');
  await go(page, '9'); // quá mức chương trình thì về đúng mức
  await expect(lyDo(page)).toHaveCount(0);
  await expect(qua(page)).not.toContainText('Đã hạ');
  await expect(page.getByLabel(`Số lượng quà ${GAC.name}`)).toHaveValue('4');
  await go(page, '0');
  await expect(lyDo(page).getByRole('textbox')).toHaveValue(''); // lý do cũ đã bỏ
  await lyDo(page).getByRole('textbox').fill('Khách không lấy quà');
  await lyDo(page).getByRole('button', { name: 'Hạ quà' }).click();
  await expect(qua(page)).toContainText('Đã hạ 0/4 — Khách không lấy quà');
  await page.keyboard.press('F7');
  const xem = page.getByRole('button', { name: 'Tiến hành thanh toán (Enter)' });
  await expect(xem.or(confirm(page))).toBeVisible();
  if (await xem.isVisible()) await xem.click();
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  const id = await receipt(page).getAttribute('data-sale-id');
  expect(await query('SELECT t.sku, t.entitled::int AS cho, t.given::int AS tang, t.reason FROM kiot_sale_tang_thieu t JOIN kiot_sale s ON s.id = t.sale_id WHERE s.doc_ref = $1', [id])).toEqual([{ sku: GAC.sku, cho: 4, tang: 0, reason: 'Khách không lấy quà' }]);
  await page.goto(`/#/don-hang/${id}`);
  await expect(page.getByRole('list', { name: 'Quà tặng thiếu' }).getByRole('listitem')).toHaveText('HAQUA · Gạc miệngTặng 0/4: Khách không lấy quà');
});

test('giỏ lưu từ trước có quà đã hạ mà thiếu lý do: không mở thanh toán, nói cần sửa gì; ghi lý do rồi bán được', async ({ page }) => {
  await hoaDon(page);
  await go(page, '1');
  await lyDo(page).getByRole('textbox').fill('tạm');
  await lyDo(page).getByRole('button', { name: 'Hạ quà' }).click();
  await expect(qua(page)).toContainText('Đã hạ 1/4 — tạm');
  await page.goto('about:blank');
  await page.goto('/#/don-hang'); // màn khác cùng địa chỉ: sửa giỏ trong máy mà màn bán không ghi đè
  await page.evaluate(() => new Promise<void>((xong, hong) => {
    const r = indexedDB.open('open-kiot-ban');
    r.onerror = () => hong(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('gio', 'readwrite'), c = tx.objectStore('gio').openCursor();
      c.onsuccess = () => { const at = c.result; if (!at) return; at.update(JSON.parse(JSON.stringify(at.value, (k, v) => (k === 'giftReason' ? undefined : v)))); at.continue(); };
      tx.oncomplete = () => { r.result.close(); xong(); };
    };
  }));
  await page.goto('/#/');
  await expect(qua(page)).toContainText('Đã hạ 1/4');
  const thu = page.getByRole('button', { name: 'Thanh toán', exact: true });
  await expect(thu).toBeDisabled();
  await expect(thu).toHaveAttribute('title', /Đã hạ quà chương trình mà chưa nhập lý do/);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toHaveCount(0);
  await go(page, '2');
  await lyDo(page).getByRole('textbox').fill('Chỉ còn hai chiếc lành');
  await lyDo(page).getByRole('button', { name: 'Hạ quà' }).click();
  await expect(thu).toBeEnabled();
});

test('hai chương trình tính trên tổng đơn dùng chung kho quà: phần của chương trình sau ghi rõ kho quà chung còn bao nhiêu, không hỏi lý do', async ({ page, request }) => {
  const post = await client(request), gifts = [{ item_id: await itemId(GAC.sku), qty: 1 }], ids: string[] = [];
  try {
    for (const code of ['HQDON1', 'HQDON2']) ids.push((await post('/api/v1/kiot/khuyen-mai', { code, name: `Quà đơn ${code}`, kind: 'order_gift', active: true, allow_stack: true, options: { min_order_total: '200000' }, rules: [{ type: 'order_gift', gifts }] })).id!);
    await open(page, 'HAQUA');
    await scan(page, GHE.barcode); // 300.000: đủ một lần quà cho mức 200.000
    await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
    await page.getByRole('checkbox', { name: /Quà đơn HQDON1/ }).click();
    await expect(qua(page)).toHaveCount(1);
    await page.getByRole('checkbox', { name: /Quà đơn HQDON2/ }).click();
    await expect(qua(page)).toHaveCount(2);
    await expect(qua(page).filter({ hasText: 'Kho quà chung còn 0/1' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeEnabled();
  } finally { for (const id of ids) await post(`/api/v1/kiot/khuyen-mai/${id}/luu-tru`, {}); }
});

test('cửa hàng vừa thôi cho mọi người giảm tay: máy chủ từ chối, màn nói bỏ dòng nào hoặc nhờ ai; bỏ giảm thì bán tiếp được', async ({ page }) => {
  const choPhep = (on: string) => query("UPDATE tenants SET settings = jsonb_set(settings, '{kiot,manual_promo_all}', to_jsonb($1::text))", [on]);
  await choPhep('on');
  try {
    await open(page, 'HAQUYEN');
    await scan(page, GAC.barcode);
    const o = page.getByLabel(`Chiết khấu % ${GAC.name}`);
    await o.fill('10');
    await o.press('Enter');
    await dialog(page).getByRole('textbox').fill('khách quen');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('total')).toHaveText('45.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await choPhep('off');
    await page.keyboard.press('Enter');
    const loi = page.getByRole('alert').filter({ hasText: 'chưa được phép tặng quà hoặc giảm ngoài chương trình' });
    await expect(loi).toContainText('Bỏ dòng giảm tay, quà ngoài CTKM');
    expect(await query("SELECT s.id FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'HAQUYEN'")).toEqual([]);
    await page.keyboard.press('Escape');
    await o.fill('');
    await o.press('Enter');
    await expect(row(page, GAC.name)).not.toContainText('GIẢM TAY');
    await expect(page.getByTestId('total')).toHaveText('50.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page)).toBeVisible();
  } finally { await choPhep('off'); }
});
