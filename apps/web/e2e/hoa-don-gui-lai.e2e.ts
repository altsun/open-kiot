// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT — E2E gửi lại hoá đơn của đơn đã đóng vì lỗi kỹ thuật, tìm đơn bằng mã bill Z, trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { client, confirm, dialog, HANG, itemId, open, receipt, scan, spyPrint } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const hop = (p: Page) => p.getByTestId('einvoice'), nut = (p: Page, name: string) => dialog(p).getByRole('button', { name, exact: true });
test.beforeEach(() => noi('kiot'));
test.afterEach(() => noi('none'));

test('không đọc được đơn thì In bill và đóng; hết lỗi thì gửi lại được ở màn Đơn hàng và ở màn Gửi thuế', async ({ page }) => {
  const HOI = '**/api/v1/kiot/hoa-don/don/*';
  await spyPrint(page);
  await open(page, 'VATLAI');
  await page.route(HOI, (r) => r.fulfill({ status: 500, body: '{}' }));
  for (let n = 0; n < 2; n++) {
    await scan(page, HANG.ao.barcode);
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await nut(page, 'In bill & đóng').click();
    await expect(receipt(page).getByRole('alert')).toContainText('Gửi lại ở màn Gửi thuế hoặc màn Đơn hàng.');
    await page.keyboard.press('Enter');
    await expect(receipt(page)).toHaveCount(0);
  }
  await page.unroute(HOI);
  const [mot, hai] = (await salesOf('VATLAI')).map((s) => String(s.sale_no));
  const gui = async () => {
    await expect(hop(page)).toHaveAttribute('data-state', 'none');
    await nut(page, 'Gửi thuế').click();
    await expect(hop(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  };
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.getByText(mot!, { exact: true }).click();
  await page.getByRole('button', { name: 'Hoá đơn điện tử', exact: true }).click();
  await gui();
  await page.goto('/#/gui-thue');
  await page.getByText(hai!, { exact: true }).click();
  await gui();
  expect(await query(`SELECT e.state, count(*)::int AS n FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VATLAI' GROUP BY 1`)).toEqual([{ state: 'done', n: 2 }]);
});

test('tìm bằng mã trên bill Z: ra đơn bán gốc và nói đó là phiếu mã Z; tìm số đơn thì nói đơn có bill Z', async ({ page, request }) => {
  const lines = [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '1' }, { line_key: '2', item_id: await itemId(HANG.mu.sku), qty: '1', is_gift: true, bill_z: true, manual_reason: 'Khách quen' }];
  const { sale_no: so } = await (await client(request))('/api/v1/kiot/ban-hang', { quay: 'VATLAI', lines, payments: [{ method: 'TM', amount: '100000' }] }) as unknown as { sale_no: string };
  await open(page, 'VATLAI');
  await page.goto('/#/gui-thue');
  const tim = page.getByRole('searchbox', { name: 'Tìm hoá đơn' }), bang = page.locator('.ks-orders');
  await tim.fill(`${so}Z`);
  await expect(bang).toContainText(`${so}Z là phiếu mã Z, không lên hoá đơn. Phiếu bán gốc là ${so}`);
  await expect(bang).toContainText('1 đơn');
  await tim.fill(so);
  await expect(bang).toContainText(`Có bill Z ${so}Z, không gửi thuế`);
  await tim.fill('khong-co-don-nay');
  await expect(page.getByText('Không có đơn nào trong bộ lọc.')).toBeVisible();
});
