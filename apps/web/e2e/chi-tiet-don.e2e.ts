// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:07 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ-DON — E2E chi tiết đơn: chuyển dòng 0đ sang bill Z (hỏi lại, một chiều, mất trả lời không ghi hai lần), ghi chú, khuyến mại từng dòng và cả đơn, tiền đã hoàn. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, client, dialog, itemId, open, spyPrint } from './mau';

const don = (p: Page) => p.getByTestId('order-detail');
const dong = (p: Page, name: string) => p.getByTestId('order-lines').locator('tbody tr').filter({ hasText: name });
const billZ = (p: Page) => p.getByRole('region', { name: 'Bill Z' });
const nutZ = (p: Page) => don(p).getByRole('button', { name: /^Sang bill Z/ });
const hoi = (p: Page) => p.getByRole('alertdialog');
const daChuyen = (saleId: string) => query('SELECT z.line_key, z.created_by_name AS ai FROM kiot_sale_chuyen_z z JOIN kiot_sale s ON s.id = z.sale_id WHERE s.doc_ref = $1', [saleId]);

test('dòng 0đ sang bill Z: hỏi lại trước, chỉ dòng 0đ có nút, mất trả lời thì gửi lại đúng một lần, bill in thành hai phiếu', async ({ page, request }) => {
  const printed = await spyPrint(page), post = await client(request);
  const s = await post('/api/v1/kiot/ban-hang', { quay: 'CTZ', note: 'Giao sau 17h\nGọi trước', payments: [{ method: 'TM', amount: '70000' }],
    lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }, { line_key: 'b', item_id: await itemId(HANG.mu.sku), unit: 'Cái', qty: '1', is_gift: true, manual_reason: 'khai trương' }] });
  await open(page, 'CTZ');
  await page.goto(`/#/don-hang/${s.sale_id}`);
  await expect(don(page)).toContainText('Giao sau 17h');
  await expect(don(page)).toContainText('Gần shop');
  await expect(dong(page, HANG.mu.name)).toContainText('Quà');
  await expect(billZ(page)).toHaveCount(0);
  await expect(nutZ(page)).toHaveCount(1);
  await nutZ(page).click();
  await expect(hoi(page)).toContainText('Bỏ gửi thuế sản phẩm này?');
  await expect(hoi(page)).toContainText('Mũ len sẽ chuyển sang bill Z để xử lý nội bộ. Không chuyển ngược lại được ở quầy.');
  await page.keyboard.press('Escape');
  await expect(hoi(page)).toHaveCount(0);
  await expect(don(page)).toBeVisible();
  expect(await daChuyen(s.sale_id!)).toEqual([]);
  await don(page).getByRole('button', { name: /^Sửa hình thức/ }).click(); // hộp con khác của chi tiết đơn: Esc cũng chỉ đóng hộp trên cùng
  await expect(dialog(page)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(1);
  await expect(don(page)).toBeVisible();

  const khoa: string[] = [];
  await page.route('**/bill-z', async (r) => {
    khoa.push(r.request().headers()['idempotency-key'] ?? '');
    if (khoa.length > 1) return r.continue();
    await r.fetch();
    await r.abort('connectionreset');
  });
  await nutZ(page).click();
  await hoi(page).getByRole('button', { name: 'Chuyển sang bill Z' }).click();
  await expect(hoi(page)).toContainText('Chưa nhận được trả lời của máy chủ');
  await hoi(page).getByRole('button', { name: 'Gửi lại' }).click();
  await expect(page.getByRole('status').filter({ hasText: `Đã chuyển Mũ len sang bill ${s.sale_no}Z` })).toBeVisible();
  expect([khoa.length, new Set(khoa).size]).toEqual([2, 1]);
  expect(await daChuyen(s.sale_id!)).toEqual([{ line_key: 'b', ai: 'Lan' }]);
  await expect(billZ(page)).toContainText(`Bill Z ${s.sale_no}Z`);
  await expect(billZ(page)).toContainText('hàng tặng, không khai thuế');
  await expect(billZ(page).locator('tbody tr')).toHaveCount(1);
  await expect(billZ(page)).toContainText('Mũ len');
  await expect(dong(page, HANG.mu.name)).toHaveCount(0);
  await expect(dong(page, HANG.khan.name)).toContainText('70.000');
  await expect(nutZ(page)).toHaveCount(0); // một chiều
  await dialog(page).getByRole('button', { name: 'In lại bill' }).click();
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text).toContain('PHIẾU HÀNG TẶNG (BILL Z)');
});

test('khuyến mại của đơn: tiền giảm từng dòng theo chương trình, danh sách có mã giảm giá và số quà; trả một phần thì hiện Đã hoàn; màn hẹp vẫn thấy tên hàng', async ({ page, request }) => {
  const post = await client(request), [mua, tang] = [await itemId(HANG_RIENG.CTKM_1.sku), await itemId(HANG_RIENG.CTKM_2.sku)], ids: string[] = [];
  const km = async (code: string, kind: string, name: string, rules: object[]) => { ids.push((await post('/api/v1/kiot/khuyen-mai', { code, name, kind, rules, active: true, allow_stack: true })).id!); };
  try {
    await km('CTAO10', 'percent', 'Bồn giảm 10%', [{ type: 'percent', item_id: mua, pct: '10' }]);
    await km('CTTANG', 'buy_get', 'Mua bồn tặng vịt', [{ type: 'buy_get', buy: [{ item_id: mua, qty: '1' }], gifts: [{ item_id: tang, qty: 1 }] }]);
    await km('CTMA15', 'voucher', 'Giảm 15.000', [{ type: 'voucher', mode: 'amount', value: '15000' }]);
    const gio = { quay: 'CTKM', lines: [{ line_key: 'a', item_id: mua, unit: 'Cái', qty: '2' }] };
    const gia = await post('/api/v1/kiot/ban-hang/bao-gia', { ...gio, promo: { coupons: ['CTMA15'] } }) as unknown as { promo: { rows: { key: string; code: string }[] } };
    const promo = { coupons: ['CTMA15'], auto_select: false, selected: gia.promo.rows.filter((r) => ['CTAO10', 'CTTANG'].includes(r.code)).map((r) => r.key) };
    const lai = await post('/api/v1/kiot/ban-hang/bao-gia', { ...gio, promo }) as unknown as { totals: { total: string } };
    expect(lai.totals.total).toBe('165000');
    const s = await post('/api/v1/kiot/ban-hang', { ...gio, promo, payments: [{ method: 'TM', amount: '165000' }] });
    await open(page, 'CTKM');
    await page.goto(`/#/don-hang/${s.sale_id}`);
    await expect(dong(page, HANG_RIENG.CTKM_1.name)).toContainText('Bồn giảm 10%: −20.000');
    await expect(dong(page, HANG_RIENG.CTKM_1.name)).toContainText('Giảm 15.000: −15.000');
    await expect(dong(page, HANG_RIENG.CTKM_2.name)).toContainText('Quà');
    const list = don(page).getByRole('list', { name: 'Chương trình khuyến mại của đơn' }).getByRole('listitem');
    await expect(list).toHaveCount(3);
    await expect(list.filter({ hasText: 'CTAO10' })).toHaveText(/^CTAO10 −20\.000$/);
    await expect(list.filter({ hasText: 'CTTANG' })).toHaveText(/^CTTANG 2 quà$/);
    await expect(list.filter({ hasText: 'CTMA15' })).toHaveText(/^CTMA15 mã ?−15\.000$/);
    await expect(don(page)).not.toContainText('Đã hoàn');
    const qua = (s as unknown as { lines: { line_key: string; is_gift: boolean }[] }).lines.filter((l) => l.is_gift).map((l) => ({ line_key: l.line_key, qty: '1' })); // trả hàng mua thì trả kèm quà
    const tra = await post('/api/v1/kiot/tra-hang', { quay: 'CTKM', sale_no: s.sale_no, refund_method: 'TM', reason: 'mua nhầm', lines: [{ line_key: 'a', qty: '1' }, ...qua] });
    await page.reload();
    await expect(don(page).locator('p').filter({ hasText: 'Đã hoàn' }).locator('b')).toHaveText(`−${Number(tra.total).toLocaleString('vi-VN')}`);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(dong(page, HANG_RIENG.CTKM_1.name).locator('td').first()).toBeVisible();
  } finally { for (const id of ids) await post(`/api/v1/kiot/khuyen-mai/${id}/luu-tru`, {}); }
});
