// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:12 PM Johnny Chu - Chu Hoàng Anh] L3-DOI-DUYET — E2E đổi hàng phải xin duyệt, trên API + PostgreSQL thật: đơn quá hạn, đơn của cửa hàng khác; hàng lỗi về kho hàng trả lại; yêu cầu hết hiệu lực lúc thanh toán.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, confirm, dialog, itemId, open, scan } from './mau';

const QL = 'quan-ly@vi-du.test', CHU = 'chu-doi@vi-du.test', KHO = 'KDOILOI';
const rule = (branch: string, accept: boolean) => query(`INSERT INTO kiot_luat_tra (tenant_id, chi_nhanh, tax_code, bad_kho, accept_other, reason, updated_by, updated_by_name)
  VALUES (9001, $1, '0101243150', $2, $3, 'thử', 'e2e', 'e2e') ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET tax_code = EXCLUDED.tax_code, bad_kho = EXCLUDED.bad_kho, accept_other = EXCLUDED.accept_other`, [branch, KHO, accept]);
type Post = Awaited<ReturnType<typeof client>>;
const sell = async (post: Post): Promise<string> => (await post('/api/v1/kiot/ban-hang', { quay: 'DOIDA', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }], payments: [{ method: 'TM', amount: '70000' }] })).sale_no!;
const requestOf = async (no: string) => (await query('SELECT y.id::text, y.status FROM kiot_yeu_cau_tra y JOIN kiot_sale s ON s.id = y.sale_id WHERE s.sale_no = $1 ORDER BY y.id DESC', [no]))[0]! as { id: string; status: string };
/** Phiếu hoàn của đơn này: quầy lập, hình thức, từng dòng, có đơn mới đi cùng hay không. */
const returned = (no: string) => query(`SELECT q.code AS quay, r.refund_method AS by, r.total::int AS back, r.approval_note, (SELECT json_agg(json_build_array(l.unit_qty::float, l.condition, l.kho) ORDER BY l.id) FROM kiot_return_line l WHERE l.return_id = r.id) AS lines,
  (SELECT n.offset_total::int FROM kiot_sale n WHERE n.exchange_return_id = r.id) AS offset FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id JOIN kiot_quay q ON q.id = r.quay_id WHERE s.sale_no = $1`, [no]);
const swap = (p: Page) => dialog(p).getByRole('button', { name: 'Đổi hàng' });

/** Mở hộp hoàn, xin duyệt một khăn rồi chờ người có quyền duyệt. */
async function ask(page: Page, no: string, bad: boolean) {
  await page.goto(`/#/hoan-hang?don=${no}`);
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'ask');
  await expect(swap(page)).toBeDisabled();
  await dialog(page).getByLabel(`Hoàn ${HANG.khan.name}`).fill('1');
  if (bad) await dialog(page).getByLabel(`Tình trạng ${HANG.khan.name}`).selectOption('bad');
  await dialog(page).getByLabel('Lý do', { exact: true }).fill('đổi loại khác');
  await dialog(page).getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'wait');
  await expect(swap(page)).toBeDisabled();
}

test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ đổi', password_hash, 'owner', now() FROM users WHERE email = $2 ON CONFLICT DO NOTHING`, [CHU, QL]);
  await rule('CNDA', true);
  await rule('CNDB', false);
});

test('đơn cửa hàng khác: chưa duyệt thì không đổi được; duyệt rồi đổi đúng dòng, đúng tình trạng, hàng lỗi về kho hàng trả lại', async ({ page, request }) => {
  const no = await sell(await client(request)), owner = await client(request, CHU);
  await open(page, 'DOIDB', QL);
  await ask(page, no, true);
  await owner(`/api/v1/kiot/tra-hang/yeu-cau/${(await requestOf(no)).id}/quyet-dinh`, { approve: true, note: 'cho đổi' });
  await dialog(page).getByRole('button', { name: 'Kiểm tra lại' }).click();
  await expect(page.getByTestId('approval')).toHaveAttribute('data-step', 'approved');
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.goto(`/#/hoan-hang?don=${no}`);
  await swap(page).click();
  const money = page.getByTestId('exchange-money');
  await expect(money).toContainText(`${HANG.khan.name} · 1 Gói · Lỗi, hết hạn`);
  await expect(page.getByTestId('exchange-approved')).toBeVisible();
  await scan(page, HANG.khan.barcode);
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-exchange')).toContainText('35.000');
  expect(await returned(no)).toEqual([{ quay: 'DOIDB', by: 'DOI_TRU', back: 35000, approval_note: 'cho đổi', lines: [[1, 'bad', KHO]], offset: 35000 }]);
  expect((await requestOf(no)).status).toBe('used');
});

test('đơn quá hạn: đang đổi dở mà yêu cầu đã dùng ở máy khác thì báo rõ và chỉ lối làm lại, không ghi đơn nào', async ({ page, request }) => {
  const post = await client(request), no = await sell(post), owner = await client(request, CHU);
  await query('UPDATE kiot_sale SET business_date = business_date - 10 WHERE sale_no = $1', [no]);
  await open(page, 'DOIDA', QL);
  await ask(page, no, false);
  const { id } = await requestOf(no);
  await owner(`/api/v1/kiot/tra-hang/yeu-cau/${id}/quyet-dinh`, { approve: true, note: '' });
  await page.reload();
  await swap(page).click();
  await expect(page.getByTestId('exchange-money')).toContainText('Nguyên vẹn');
  await scan(page, HANG.khan.barcode);
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  // máy khác lập phiếu hoàn theo chính yêu cầu này
  await owner('/api/v1/kiot/tra-hang', { quay: 'DOIDA', sale_no: no, lines: [{ line_key: 'a', qty: '1' }], reason: 'đổi loại khác', refund_method: 'TM', approval_id: id });
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ks-problem')).toContainText('Yêu cầu này đã dùng cho một phiếu hoàn khác');
  await expect(page.locator('.ks-problem')).toContainText('Bấm Bỏ phần hoàn');
  expect(await returned(no)).toEqual([{ quay: 'DOIDA', by: 'TM', back: 35000, approval_note: expect.any(String), lines: [[1, 'good', 'KE2E']], offset: null }]);
});
