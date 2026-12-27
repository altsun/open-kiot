// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:16 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — E2E voucher cửa hàng và voucher hãng ở màn bán trên API + PostgreSQL thật.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, client, confirm, dialog, itemId, open, scan, spyPrint } from './mau';

const NAM = { phone: '0944000003', name: 'Chị Năm Voucher' }, KHAC = { phone: '0900000111', name: 'Chị Hoa' }, SAU = { phone: '0944000004', name: 'Anh Sáu Voucher' };
const total = (p: Page) => p.getByTestId('total');
const khung = (p: Page) => p.getByRole('region', { name: 'Voucher của khách' });
const co = (p: Page, ma: string) => p.getByTestId('voucher-owned').filter({ hasText: ma });
const chon = (p: Page, ma: string) => p.getByTestId('voucher-chosen').filter({ hasText: ma });
const o = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const khach = async (p: Page, k: { phone: string; name: string }) => { await o(p).fill(k.phone); await p.getByRole('option', { name: k.name }).click(); };
const mo = (p: Page) => p.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
const nhap = async (p: Page, ma: string) => { await khung(p).getByLabel('Mã voucher').fill(ma); await p.keyboard.press('Enter'); };
const ma = async (dot: string) => (await query('SELECT v.code FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id WHERE c.code = $1 ORDER BY v.id', [dot])).map((r) => String(r.code));

async function nen(request: APIRequestContext) {
  const post = await client(request);
  const dot = async (code: string, them: object, phat: object) => {
    const c = await post('/api/v1/kiot/voucher/dot', { code, name: `Đợt ${code}`, kind: 'cash', issuer: 'shop', discount_value: '20000', branches: [], valid_from: '2026-01-01', valid_days: 30, ...them });
    if (Object.keys(phat).length) await post(`/api/v1/kiot/voucher/dot/${c.id}/ma`, { id: c.id, ...phat });
  };
  return { post, dot };
}

test('voucher của khách: dùng voucher cửa hàng và voucher hãng ở một đơn, khách trả phần còn lại; bill ghi cả hai; mã đã dùng thì báo ở đơn nào; hãng trả hết thì không thu tiền', async ({ page, request }) => {
  const { post, dot } = await nen(request);
  await post('/api/v1/kiot/khach', NAM);
  await dot('E2ECH', {}, { mode: 'generate', phones: [NAM.phone] });
  await dot('E2EHANG', { issuer: 'brand', brand_partner: 'NCC-HANG', payment_method: 'VC-HANG', discount_value: '50000' }, { mode: 'generate', phones: [NAM.phone], per_phone: 2 });
  const [ch] = await ma('E2ECH'), [h1, h2] = await ma('E2EHANG');
  const printed = await spyPrint(page);
  await open(page, 'VCHANG');
  await scan(page, HANG.ao.barcode);
  await mo(page);
  await expect(page.getByTestId('coupon')).toHaveCount(0);
  await expect(khung(page)).toHaveCount(0); // chưa chọn khách
  await khach(page, NAM);
  await expect(page.getByTestId('voucher-owned')).toHaveCount(3);
  await expect(co(page, ch!)).toContainText('Đợt E2ECH · 20.000đ · cửa hàng · HSD ');
  await expect(co(page, h1!)).toContainText('50.000đ · hãng');
  await page.getByRole('button', { name: `Dùng voucher ${h1}` }).click();
  await expect(chon(page, h1!)).toContainText('hãng trả 50.000');
  await expect(total(page)).toHaveText('50.000');
  await page.getByRole('button', { name: `Dùng voucher ${ch}` }).click();
  await expect(total(page)).toHaveText('30.000'); // 100.000 − 20.000 cửa hàng − 50.000 hãng
  await expect(page.locator('.ks-total dt')).toHaveText('Khách phải trả');
  await expect(page.getByTestId('sum-discount')).toHaveText('−20.000');
  await page.getByRole('button', { name: `Bỏ voucher ${ch}` }).click();
  await expect(total(page)).toHaveText('50.000');
  await page.getByRole('button', { name: `Dùng voucher ${ch}` }).click();
  await mo(page); // gập khung: dòng voucher vẫn hiện dưới tổng
  await expect(page.getByTestId('voucher-lines')).toContainText(`Voucher ${ch} (Đợt E2ECH): −20.000`);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await dialog(page).getByLabel('Khách đưa').fill('50000');
  await expect(page.getByTestId('change')).toHaveText('20.000');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('80.000');
  await expect(page.getByTestId('receipt-change')).toHaveText('20.000');
  await expect(page.getByTestId('receipt-voucher')).toHaveText(['−20.000', '50.000']);
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  for (const x of [`Voucher ${h1} (Đợt E2EHANG)`, `Voucher ${ch} (Đợt E2ECH)`]) expect(printed[0]!.text).toContain(x);
  const [don] = await query(`SELECT s.sale_no, s.total::int AS total, (SELECT json_agg(json_build_array(p.method_code, p.amount::int) ORDER BY p.method_code) FROM kiot_sale_payment p WHERE p.sale_id = s.id) AS tien FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VCHANG'`);
  expect([don!.total, don!.tien]).toEqual([80000, [['TM', 30000], ['VOUCHER', 50000]]]);
  await page.keyboard.press('Enter');
  // Đơn sau: mã cũ báo đúng đơn đã dùng, không chặn bán; mã hãng thứ hai trả hết đơn
  await scan(page, HANG.khan.barcode); // 35.000
  await khach(page, NAM);
  await mo(page);
  await expect(page.getByTestId('voucher-owned')).toHaveCount(1);
  await nhap(page, ch!.toLowerCase());
  await expect(chon(page, ch!)).toContainText(`đã dùng ở đơn ${don!.sale_no}`);
  await expect(total(page)).toHaveText('35.000');
  await page.getByRole('button', { name: `Dùng voucher ${h2}` }).click();
  await expect(total(page)).toHaveText('0');
  await page.keyboard.press('F9'); // không còn gì để chia ⇒ vẫn là hộp tiền mặt với số 0
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('35.000');
  expect(await query(`SELECT p.method_code AS m, p.amount::int AS a FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VCHANG' ORDER BY p.id DESC LIMIT 1`)).toEqual([{ m: 'VOUCHER', a: 35000 }]);
  expect(await query('SELECT status FROM kiot_voucher_code WHERE code = $1', [ch])).toEqual([{ status: 'used' }]);
});

test('nhập mã lô: giảm phần trăm có mức tối đa, chưa đủ đơn tối thiểu thì báo mà không áp; quầy khác vừa dùng thì đơn bị từ chối kèm hướng xử lý; đổi khách thì bỏ mã; mua đủ thì phát mã lần sau', async ({ page, request }) => {
  const { post, dot } = await nen(request), khan = await itemId(HANG_RIENG.VCMA.sku), ao = await itemId(HANG.ao.sku);
  await post('/api/v1/kiot/khach', SAU);
  await dot('E2EPT', { discount_type: 'percent', discount_value: '10', max_discount: '8000', min_order: '50000' }, { mode: 'batch', qty: 2 });
  await dot('E2EPT2', { discount_type: 'percent', discount_value: '10' }, { mode: 'batch', qty: 1 });
  await dot('E2ELS', { kind: 'next_purchase', item_ids: [khan], discount_value: '10000', auto_rule: { items: [khan], min_qty: '2', branches: [] } }, {});
  const [a] = await ma('E2EPT'), [b] = await ma('E2EPT2');
  await open(page, 'VCMA');
  await scan(page, HANG_RIENG.VCMA.barcode); // 30.000
  await khach(page, SAU);
  await mo(page);
  await expect(page.getByTestId('voucher-owned')).toHaveCount(0);
  await nhap(page, 'KHONGCO');
  await expect(chon(page, 'KHONGCO')).toContainText('Không có voucher KHONGCO');
  await page.getByRole('button', { name: 'Bỏ voucher KHONGCO' }).click();
  await nhap(page, a!.toLowerCase());
  await expect(chon(page, a!)).toContainText('Đơn chưa đạt 50.000đ');
  await expect(total(page)).toHaveText('30.000');
  await scan(page, HANG.ao.barcode); // 130.000, 10% = 13.000, tối đa 8.000
  await expect(chon(page, a!)).toContainText('−8.000');
  await expect(total(page)).toHaveText('122.000');
  await page.getByRole('button', { name: `Bỏ voucher ${a}` }).click();
  await nhap(page, b!);
  await expect(total(page)).toHaveText('117.000'); // không trần: 13.000
  // Quầy khác dùng mất mã trong lúc hộp tiền đang mở
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await post('/api/v1/kiot/ban-hang', { quay: 'VCHANG', partner_phone: '0944000005', partner_name: 'Khách quầy khác', lines: [{ line_key: '1', item_id: ao, qty: '1' }], vouchers: [b], payments: [{ method: 'TM', amount: '90000' }] });
  await page.keyboard.press('Enter');
  const loi = page.getByRole('alert').filter({ hasText: `Voucher ${b} đã dùng` }).filter({ hasText: 'Đơn chưa được tạo' });
  await expect(loi).toBeVisible();
  await expect(chon(page, b!)).toContainText('đã dùng ở đơn');
  await expect(total(page)).toHaveText('130.000');
  await nhap(page, a!);
  await expect(total(page)).toHaveText('122.000');
  await page.locator('.ks-customer-x').click();
  await khach(page, KHAC); // đổi khách: mã đã chọn rơi ra
  await expect(page.getByTestId('voucher-chosen')).toHaveCount(0);
  await expect(total(page)).toHaveText('130.000');
  await page.locator('.ks-customer-x').click();
  await khach(page, SAU);
  await scan(page, HANG_RIENG.VCMA.barcode);
  await expect(total(page)).toHaveText('160.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-issued')).toContainText('10.000đ · HSD ');
  expect(await ma('E2ELS')).toHaveLength(1);
  await page.keyboard.press('Enter');
  // Lần sau: voucher tự hiện, chỉ trừ vào mặt hàng áp dụng; đợt voucher hãng thiếu hình thức thanh toán thì không lập được nên quầy không gặp
  await scan(page, HANG_RIENG.VCMA.barcode);
  await khach(page, SAU);
  const the = page.getByTestId('voucher-owned');
  await expect(the).toContainText('Đợt E2ELS · 10.000đ');
  await the.getByRole('button').click();
  await expect(total(page)).toHaveText('20.000');
  await expect(dot('E2ETHIEU', { issuer: 'brand', brand_partner: 'NCC-HANG' }, {})).rejects.toThrow('Voucher hãng phải có hình thức thanh toán kế toán đã khai');
});
