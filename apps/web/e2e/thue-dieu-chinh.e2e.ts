// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:46 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — E2E hoá đơn điều chỉnh của phiếu trả trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const box = (p: Page) => p.getByTestId('adjustment');
const CHU = 'chu-dc@vi-du.test'; // đơn có hoá đơn mã số thuế: quản lý cửa hàng không trả được, người có quyền kế toán lập phiếu (L2-TRA-DUYET)
let post: Awaited<ReturnType<typeof client>>, sale = { sale_id: '', sale_no: '' };
const tra = async (qty: string) => (await post('/api/v1/kiot/tra-hang', { quay: 'THUE', sale_no: sale.sale_no, lines: [{ line_key: '1', qty }], reason: 'Khách đổi ý', refund_method: 'TM' }) as unknown as { return_no: string }).return_no;

test.beforeAll(async ({ request }) => {
  await noi('kiot');
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  post = await client(request, CHU);
  sale = await post('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '3' }], payments: [{ method: 'TM', amount: '300000' }] }) as unknown as typeof sale;
});
test.afterAll(() => noi('none'));

test('trả hàng sau khi xuất hoá đơn: xem trước số giảm rồi mới gửi, có số riêng; phiếu trả tiếp theo là một hoá đơn khác', async ({ page, request }) => {
  post = await client(request, CHU); // request của beforeAll không dùng lại trong bài được
  await post(`/api/v1/kiot/hoa-don/don/${sale.sale_id}/phat-hanh`, { buyer: { tax_code: '0101243150', name: 'Công ty Mẫu', address: '1 phố Mẫu' } });
  const no = await tra('1');
  await expect.poll(async () => (await query('SELECT e.state FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [sale.sale_id]))[0]?.state, { timeout: 15_000 }).toBe('done');
  await open(page, 'THUE');
  await page.getByRole('link', { name: 'Gửi thuế' }).click();
  await expect(page.getByRole('row').filter({ hasText: no })).toContainText('Điều chỉnh hoàn'); // ca khác ở quầy này cũng có phiếu trả
  await page.getByRole('row').filter({ hasText: no }).getByRole('button', { name: 'Xem trước' }).click();
  await expect(box(page)).toHaveAttribute('data-state', 'none');
  await expect(box(page)).toContainText('GIALAP');
  await expect(box(page)).toContainText('mã số thuế 0101243150');
  await expect(page.getByTestId('adjustment-total')).toContainText('−100.000');
  expect(await query('SELECT 1 FROM kiot_einvoice e JOIN kiot_return r ON r.id = e.return_id WHERE r.return_no = $1', [no])).toHaveLength(0); // mới xem, chưa gửi gì
  await dialog(page).getByRole('button', { name: 'Gửi hoá đơn điều chỉnh' }).click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(page.getByTestId('adjustment-no')).toContainText('GIALAP');
  await page.reload();
  await expect(box(page)).toHaveAttribute('data-state', 'done');
  await expect(dialog(page).getByRole('button', { name: /Gửi/ })).toHaveCount(0);
  const tiep = await tra('2');
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(page.getByRole('row').filter({ hasText: no }).getByRole('button', { name: 'Xem chi tiết' })).toBeVisible();
  await page.getByRole('row').filter({ hasText: tiep }).getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.getByTestId('adjustment-total')).toContainText('−200.000');
  // L3-TRA-QL — từ chi tiết phiếu ở lịch sử hoàn hàng: phiếu đã có hoá đơn thì xem số, phiếu chưa có thì gửi
  await page.goto('/#/hoan-hang');
  for (const [phieu, nut] of [[no, /GIALAP/], [tiep, /điều chỉnh/]] as const) {
    await page.locator('.ks-orders tbody tr').filter({ hasText: phieu }).click();
    await expect(dialog(page).getByRole('button', { name: nut })).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Đóng' }).last().click();
  }
});
