// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:25 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CA — E2E màn Gửi thuế: khoảng ngày, dải tổng có phiếu điều chỉnh, nhãn và màu từng trạng thái, phiếu điều chỉnh lỗi mở lại gửi lại được. Nhà cung cấp hoá đơn là GIẢ LẬP; bảy trạng thái đặt bằng SQL.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const chip = (p: Page, name: RegExp) => p.getByRole('group', { name: 'Trạng thái' }).getByRole('button', { name });
const ngay = (n: number) => new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())) + n * 86_400_000).toISOString().slice(0, 10);
const CU = ngay(-3); // ngày riêng của bài này, không lẫn đơn của bài khác
type Sale = { sale_id: string; sale_no: string };
const STATES = [['none', 'Chưa gửi', 'warning'], ['queued', 'Đang xử lý', 'info'], ['issued', 'Đã phát hành', 'info'], ['done', 'Thành công', 'success'], ['issue_error', 'Lỗi phát hành', 'danger'], ['cqt_error', 'Lỗi gửi thuế', 'danger'], ['skipped', 'Không cần gửi', 'warning'], ['accounting', 'Chờ kế toán', 'warning']] as const;
const sales = new Map<string, Sale>();
let tra = '';
const CHU = 'chu-th@vi-du.test'; // đơn có hoá đơn mã số thuế: chỉ người có quyền kế toán lập phiếu trả (L2-TRA-DUYET)

test.beforeAll(async ({ request }) => {
  await noi('kiot');
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  const post = await client(request, CHU), item = await itemId(HANG.ao.sku);
  for (const [state] of STATES) {
    const s = await post('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: item, qty: '2' }], payments: [{ method: 'TM', amount: '200000' }] }) as unknown as Sale;
    sales.set(state, s);
    if (state === 'done') {
      await post(`/api/v1/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { tax_code: '0101243150', name: 'Công ty Mẫu', address: '1 phố Mẫu' } });
      await expect.poll(async () => (await query('SELECT e.state FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [s.sale_id]))[0]?.state, { timeout: 15_000 }).toBe('done');
      // mã số thuế mà nhà cung cấp giả lập từ chối: hoá đơn điều chỉnh sẽ lỗi
      await query(`UPDATE kiot_einvoice e SET buyer = buyer || '{"tax_code":"0000000000"}' FROM kiot_sale s WHERE s.id = e.sale_id AND s.doc_ref = $1`, [s.sale_id]);
      tra = (await post('/api/v1/kiot/tra-hang', { quay: 'THUE', sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi ý', refund_method: 'TM' }) as unknown as { return_no: string }).return_no;
    } else if (state !== 'none') {
      const no = ['issued', 'cqt_error'].includes(state) ? `THU-${state}-${s.sale_no}` : '', step = state === 'queued' ? 'issue' : state === 'issued' ? 'cqt' : 'none';
      await query(`INSERT INTO kiot_einvoice (tenant_id, sale_id, state, invoice_no, invoice_date, next_step, next_at, created_by) SELECT tenant_id, id, $2, $3, CASE WHEN $3 <> '' THEN now()::date END, $4, now() + interval '1 day', 'e2e' FROM kiot_sale WHERE doc_ref = $1`, [s.sale_id, state, no, step]);
    }
    await query('UPDATE kiot_sale SET business_date = $2 WHERE doc_ref = $1', [s.sale_id, CU]);
  }
});
test.afterAll(() => noi('none'));

const vn = (iso: string) => iso.split('-').reverse().join('/');
const o = (p: Page, i: number) => p.locator('.ks-filters .bz-date input').nth(i);
async function chonNgay(page: Page, from: string, to: string) {
  await o(page, 0).fill(vn(from)); await page.keyboard.press('Enter');
  await o(page, 1).fill(vn(to)); await page.keyboard.press('Enter');
}

test('mặc định hôm nay; chọn khoảng ngày cũ thì thấy đúng đơn ngày đó, đủ tám nhãn và màu; bấm Hôm nay thì về lại', async ({ page }) => {
  await open(page, 'THUE');
  await page.goto('/#/gui-thue');
  const cu = sales.get('none')!.sale_no;
  await expect(o(page, 0)).toHaveValue(vn(ngay(0)));
  await expect(page.getByRole('row').filter({ hasText: tra })).toBeVisible(); // phiếu trả lập hôm nay
  await expect(page.getByText(cu, { exact: true })).toHaveCount(0);
  await chonNgay(page, CU, CU);
  await expect(page.getByText(cu, { exact: true })).toBeVisible();
  for (const [state, label, tone] of STATES) {
    const nhan = page.getByRole('row').filter({ hasText: sales.get(state)!.sale_no }).locator('.bz-badge').first();
    await expect(nhan).toHaveText(label);
    await expect(nhan).toHaveClass(new RegExp(`bz-badge-${tone}`));
  }
  await expect(chip(page, /^Đã gửi 1$/)).toBeVisible();
  await expect(chip(page, /^Chưa gửi 4$/)).toBeVisible();
  await expect(chip(page, /^Lỗi 2$/)).toBeVisible();
  await chip(page, /^Lỗi 2$/).click();
  await expect(page.getByText(cu, { exact: true })).toHaveCount(0);
  await expect(page.getByText(sales.get('cqt_error')!.sale_no, { exact: true })).toBeVisible();
  await chip(page, /^Lỗi 2$/).click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(o(page, 1)).toHaveValue(vn(ngay(0)));
  await expect(page.getByRole('row').filter({ hasText: tra })).toBeVisible();
});

test('phiếu điều chỉnh: tính vào Chưa gửi, gửi hỏng thì sang Lỗi, mở lại thấy ngay câu lỗi và Gửi lại được', async ({ page }) => {
  const box = page.getByTestId('adjustment'), dong = page.getByRole('row').filter({ hasText: tra });
  await open(page, 'THUE');
  await page.goto('/#/gui-thue');
  await chip(page, /^Chưa gửi/).click();
  await expect(dong).toContainText('Điều chỉnh hoàn');
  await dong.getByRole('button', { name: 'Xem trước' }).click();
  await expect(box).toHaveAttribute('data-state', 'none');
  await dialog(page).getByRole('button', { name: 'Gửi hoá đơn điều chỉnh' }).click();
  await expect(box).toHaveAttribute('data-state', 'issue_error', { timeout: 15_000 });
  await page.reload();
  await expect(box).toHaveAttribute('data-state', 'issue_error');
  await expect(box).toContainText('Mã số thuế người mua không tồn tại');
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await chip(page, /^Lỗi/).click();
  await expect(dong).toBeVisible();
  await query(`UPDATE kiot_einvoice e SET buyer = buyer || '{"tax_code":"0101243150"}' FROM kiot_sale s WHERE s.id = e.sale_id AND s.doc_ref = $1`, [sales.get('done')!.sale_id]);
  await dong.getByRole('button').click();
  await dialog(page).getByRole('button', { name: /Gửi lại/ }).click();
  await expect(box).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await chip(page, /^Đã gửi/).click();
  await expect(dong).toBeVisible();
});
