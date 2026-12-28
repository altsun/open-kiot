// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:41 PM Johnny Chu - Chu Hoàng Anh] L4-DANH-MUC — E2E tìm hàng ở màn bán: thứ tự gợi ý, nhiều mã vạch, hàng một ĐVT, hàng nội bộ 0đ, dòng không khai thuế không lên hoá đơn.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { client, confirm, open, receipt, row, scan, search } from './mau';

test('tìm bỏ dấu, theo từng từ, đúng thứ tự; mã vạch nào của mặt hàng cũng quét được; nội bộ 0đ ở mọi ĐVT; bỏ khai thuế thì không lên hoá đơn', async ({ page, request }) => {
  const post = await client(request);
  const hang = async (code: string, name: string, o: { gia?: string; thung?: string; ma?: string[]; them?: object }) => {
    const d = await post('/api/v1/catalog/item', { code, name, uom: 'Hộp' }), id = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/hang-ban', { item_id: id, tax_code: 'R08', ...o.them });
    if (o.gia) await post('/api/v1/kiot/gia', { item_id: id, unit: 'Hộp', kho: '', gia: o.gia });
    if (o.thung) { await post(`/api/v1/catalog/item/${id}/units`, { item_id: id, unit: 'Thùng', ratio: 12 }); await post('/api/v1/kiot/gia', { item_id: id, unit: 'Thùng', kho: '', gia: o.thung }); }
    for (const x of o.ma ?? []) await post(`/api/v1/catalog/item/${id}/codes`, { kind: 'barcode', code: x });
    await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KE2E', lines: [{ item_id: id, counted: '100' }] });
  };
  await hang('YENMACH', 'Quế thơm', { gia: '1000' });
  await hang('TIM1', 'Cháo yến mạch gà', { gia: '20000', ma: ['8800000000013', '8800000000020/8800000000037'] });
  await hang('TIM2', 'Yến mạch cán', { gia: '30000', them: { khai_thue: false } });
  await hang('TIM3', 'Quà nội bộ yến', { gia: '50000', thung: '500000', them: { noi_bo: true } });
  await open(page, 'TIMHANG');
  const found = page.locator('#ks-found tbody tr');
  await search(page).fill('yen mach');
  await expect(found).toHaveCount(2);
  await expect(found.nth(0)).toContainText('Yến mạch cán');
  await expect(found.nth(1)).toContainText('Cháo yến mạch gà');
  await search(page).fill('mach ga');
  await expect(found).toHaveCount(1);
  await search(page).fill('yenmach');
  await expect(found.nth(0)).toContainText('Quế thơm');
  await search(page).fill('');

  await scan(page, '8800000000013', '8800000000020', '8800000000037');
  const chao = row(page, 'Cháo yến mạch gà');
  await expect(chao.getByLabel(/^Số lượng/)).toHaveValue('3');
  await scan(page, 'TIM2', 'TIM3');
  await expect(row(page, 'Yến mạch cán')).toContainText('30.000');
  await expect(row(page, 'Yến mạch cán')).toContainText('Hộp');
  await expect(row(page, 'Yến mạch cán').getByLabel(/^Đơn vị tính/)).toHaveCount(0);
  const qua = row(page, 'Quà nội bộ yến');
  await expect(page.getByTestId('total')).toContainText('90.000');
  await qua.getByLabel(/^Đơn vị tính/).selectOption('Thùng');
  await expect(page.getByTestId('total')).toContainText('90.000');
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  const sale = (await salesOf('TIMHANG'))[0]!;
  expect(await query('SELECT l.name, l.unit, l.gross::int AS gross, l.send_tax AS thue FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id WHERE s.sale_no = $1 ORDER BY l.id', [sale.sale_no])).toEqual([
    { name: 'Cháo yến mạch gà', unit: 'Hộp', gross: 60000, thue: true }, { name: 'Yến mạch cán', unit: 'Hộp', gross: 30000, thue: false }, { name: 'Quà nội bộ yến', unit: 'Thùng', gross: 0, thue: false }]);
});

// L4-DVT
test('ĐVT bán chính được chọn sẵn khi quét; đổi sang ĐVT khác thì giá theo ĐVT đó; chưa đánh dấu thì chọn ĐVT nhỏ nhất có giá', async ({ page, request }) => {
  const post = await client(request);
  for (const [code, name, chinh] of [['DVT1', 'Sữa hộp bán theo lốc', true], ['DVT2', 'Sữa hộp bán lẻ', false]] as const) {
    const d = await post('/api/v1/catalog/item', { code, name, uom: 'Hộp' }), id = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/hang-ban', { item_id: id, tax_code: 'R08' });
    await post(`/api/v1/catalog/item/${id}/units`, { item_id: id, unit: 'Lốc', ratio: 4, isDefault: chinh });
    await post('/api/v1/kiot/gia', { item_id: id, unit: 'Hộp', kho: '', gia: '10000' }); await post('/api/v1/kiot/gia', { item_id: id, unit: 'Lốc', kho: '', gia: '38000' });
    await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KE2E', lines: [{ item_id: id, counted: '100' }] });
  }
  await open(page, 'TIMHANG');
  await scan(page, 'DVT1', 'DVT2');
  const loc = row(page, 'Sữa hộp bán theo lốc').getByLabel(/^Đơn vị tính/);
  await expect(loc).toHaveValue('Lốc');
  await expect(row(page, 'Sữa hộp bán lẻ').getByLabel(/^Đơn vị tính/)).toHaveValue('Hộp');
  await expect(page.getByTestId('total')).toContainText('48.000');
  await loc.selectOption('Hộp');
  await expect(page.getByTestId('total')).toContainText('20.000');
});

// L1-KHONG-GIA — open-pos@104b3075:react/src/features/cart/stockGuard.ts:13, checkout/checkout.ts:43
test('mã không gửi thuế chưa khai giá vẫn vào giỏ 0đ và bán được; hàng gửi thuế khai giá 0 thì không vào giỏ; mã đó vừa phải gửi thuế thì không thanh toán được', async ({ page, request }) => {
  const post = await client(request), ids: Record<string, string> = {};
  for (const [code, name, gia, them] of [['KGZ', 'Túi giấy tặng kèm', '', { gui_thue: false }], ['KGT', 'Khung ảnh bé', '50000', {}], ['KG0', 'Lịch để bàn', '0', {}]] as const) {
    const d = await post('/api/v1/catalog/item', { code, name, uom: 'Cái' }), id = ids[code] = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/hang-ban', { item_id: id, tax_code: 'R08', ...them });
    if (gia) await post('/api/v1/kiot/gia', { item_id: id, unit: 'Cái', kho: '', gia });
    await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KE2E', lines: [{ item_id: id, counted: '100' }] });
  }
  await open(page, 'KHONGGIA');
  await scan(page, 'KG0');
  await expect(page.getByRole('alert').filter({ hasText: 'Lịch để bàn (Cái) chưa bán được: chưa có giá' })).toBeVisible();
  await scan(page, 'KGT', 'KGZ');
  const tui = row(page, 'Túi giấy tặng kèm');
  await expect(tui).toBeVisible();
  await expect(tui).not.toContainText('chưa khai giá');
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(2);
  await expect(page.getByTestId('total')).toHaveText('50.000');

  await query('UPDATE kiot_hang_ban SET gui_thue = true WHERE item_id = $1', [ids.KGZ]);
  await page.keyboard.press('F7');
  await expect(page.getByText('chưa có giá ở cửa hàng').first()).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  expect(await salesOf('KHONGGIA')).toEqual([]);

  await query('UPDATE kiot_hang_ban SET gui_thue = false WHERE item_id = $1', [ids.KGZ]);
  await page.reload();
  await expect(page.getByTestId('total')).toHaveText('50.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  const sale = (await salesOf('KHONGGIA'))[0]!;
  expect(await query('SELECT l.sku, l.gross::int AS gross, l.send_tax AS thue, l.is_gift AS qua FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id WHERE s.sale_no = $1 ORDER BY l.id', [sale.sale_no])).toEqual([
    { sku: 'KGT', gross: 50000, thue: true, qua: false }, { sku: 'KGZ', gross: 0, thue: false, qua: false }]);
});
