// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-NKCK — E2E nhật ký thay đổi và báo cáo chuyển kho nội bộ trên API + PostgreSQL thật: lọc, mở bản ghi, sao chép, khoảng ngày, chiều, trạng thái, Excel.
import { expect, test, type Page } from '@playwright/test';
import { btn, file, line, TODAY, VN } from './kho-mau';
import { client, dialog, open, vaoChiNhanh } from './mau';

const so: string[] = [];
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => {
  const boss = await client(request), id: string[] = [];
  for (const [sku, name, gia] of [['0NK1', 'Khăn sữa', '20000'], ['0NK2', 'Yếm tròn', '15000']] as const) {
    const d = await boss('/api/v1/catalog/item', { code: sku, name, uom: 'Cái' }); id.push(String(d.item_id ?? d.id));
    await boss('/api/v1/kiot/gia', { item_id: id.at(-1), unit: 'Cái', kho: '', gia });
  }
  await boss('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KL', lines: id.map((item_id) => ({ item_id, counted: '100' })) });
  const di = { from_kho: 'KL', from_branch: 'CNL', to_kho: 'KM', to_branch: 'CNM' };
  const a = await boss('/api/v1/kiot/chuyen-kho', { ...di, mode: 'draft', lines: [{ line_key: 'a', item_id: id[0], qty: '5' }, { line_key: 'b', item_id: id[1], qty: '2' }] });
  await boss('/api/v1/kiot/chuyen-kho/sua', { transfer_ref: a.transfer_ref, version: 1, ...di, note: 'gấp', lines: [{ line_key: 'a', item_id: id[0], qty: '7.5' }] });
  await boss('/api/v1/kiot/chuyen-kho/huy', { transfer_ref: a.transfer_ref, reason: 'lập nhầm' });
  const b = await boss('/api/v1/kiot/chuyen-kho', { ...di, note: 'xe sáng', lines: [{ line_key: 'a', item_id: id[0], qty: '10' }, { line_key: 'b', item_id: id[1], qty: '4', note: 'móp' }] });
  await boss('/api/v1/kiot/chuyen-kho/nhan', { transfer_ref: b.transfer_ref });
  const c = await boss('/api/v1/kiot/chuyen-kho', { ...di, lines: [{ line_key: 'a', item_id: id[1], qty: '1' }] });
  so.push(...[a, b, c].map((x) => String(x.transfer_no)));
});
async function man(page: Page, tab: string, quay: 'NKA' | 'NKB' = 'NKA', cn = 'CNL') {
  await open(page, quay);
  await page.getByRole('link', { name: 'Phiếu chuyển kho' }).click();
  await vaoChiNhanh(page, cn, page.getByRole('combobox', { name: 'Chi nhánh', exact: true }));
  await page.getByRole('link', { name: tab, exact: true }).click();
  await expect(page.getByRole('link', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
}

test('nhật ký: mới nhất trước, lọc theo chiều và cần chú ý; mở bản ghi thấy lý do, trước → sau, dòng hàng, bản ghi gốc sao chép được', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await man(page, 'Nhật ký thay đổi');
  const dong = page.getByRole('list', { name: 'Nhật ký thay đổi chuyển kho' }).locator(':scope > li'), loc = page.getByRole('group', { name: 'Lọc nhật ký' });
  await expect(dong.getByRole('heading')).toHaveText(['Lập phiếu và xuất kho', 'Nhận đủ hàng', 'Lập phiếu và xuất kho', 'Huỷ phiếu', 'Sửa phiếu nháp', 'Lập phiếu nháp']);
  await expect(dong.first()).toContainText(`Xuất kho · ${so[2]} · Người làm: Quản lý`);
  await loc.getByRole('button', { name: 'Cần chú ý' }).click();
  await expect(dong.getByRole('heading')).toHaveText(['Huỷ phiếu', 'Sửa phiếu nháp']);
  await dong.first().getByRole('button', { name: 'Chi tiết' }).click();
  await expect(dong.first()).toContainText('Lý do: lập nhầm');
  await expect(dong.first().getByRole('table', { name: 'Thay đổi' })).toHaveCount(0);
  const sua = dong.nth(1);
  await sua.getByRole('button', { name: 'Chi tiết' }).click();
  await expect(sua.getByRole('table', { name: 'Thay đổi' }).locator('tbody tr')).toHaveText(['Đổi ghi chú phiếu(trống)gấp', 'Đổi số lượng0NK157,5', 'Bỏ dòng0NK220 (bỏ)']);
  await expect(sua.getByRole('table', { name: 'Dòng hàng' }).locator('tbody td')).toHaveText(['1', '0NK1', 'Khăn sữa', 'Cái', '7,5']);
  await sua.getByRole('button', { name: 'Sao chép' }).click();
  await expect(sua.getByRole('status')).toHaveText('Đã sao chép bản ghi.');
  const chep = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as Record<string, unknown>;
  expect(chep).toMatchObject({ transfer_no: so[0], event: 'edited', version: 2 });
  await expect(sua.locator('pre')).toContainText(`"transfer_no": "${so[0]}"`);
  await sua.getByRole('button', { name: 'Thu gọn' }).click();
  await expect(sua.locator('pre')).toHaveCount(0);
  await loc.getByRole('button', { name: 'Chuyển về' }).click();
  await expect(page.getByText('Chưa có nhật ký nào ở bộ lọc này.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Chi nhánh', exact: true }).selectOption('CNM');
  await expect(dong.getByRole('heading')).toHaveText(['Lập phiếu và xuất kho', 'Nhận đủ hàng', 'Lập phiếu và xuất kho']); // bên nhận không thấy phiếu nháp đã huỷ
});

test('báo cáo: từng dòng hàng có giá, tổng, lọc chiều và trạng thái, khoảng ngày sai thì chặn, Excel đúng dòng đang xem, bấm dòng mở phiếu', async ({ page }) => {
  await man(page, 'Báo cáo chuyển kho nội bộ');
  const bang = page.getByRole('table', { name: 'Báo cáo chuyển kho nội bộ' }), hang = bang.locator('tbody tr'), chon = (n: string) => page.getByRole('combobox', { name: n, exact: true }), apDung = btn(page, 'Lọc');
  await expect(hang).toHaveCount(4);
  await expect(line(page, so[1]!, '0NK2').locator('td')).toHaveText(['3', VN, so[1]!, 'Xuất kho', 'CNM (KM)', '0NK2', 'Yếm tròn', 'Cái', '4', '15.000', '60.000', '—', '—', 'xe sáng · móp', 'Đã nhận']);
  await expect(bang.locator('tfoot td')).toHaveText(['4', 'Tổng trang này', '22,5', '', '425.000', '']);
  await chon('Trạng thái').selectOption({ label: 'Đã huỷ / từ chối' });
  await expect(hang).toHaveCount(4); // chưa bấm Lọc thì chưa đổi
  await apDung.click();
  await expect(hang).toHaveCount(1);
  await expect(hang).toContainText('Đã huỷ');
  const f = await file(page, 'Xuất Excel');
  expect(f.name).toMatch(new RegExp(`^bao-cao-chuyen-kho-noi-bo-${TODAY}-${TODAY}-\\d{12}\\.xls$`));
  expect(f.rows).toHaveLength(3);
  expect(f.rows[1]!.slice(5, 11)).toEqual(['0NK1', 'Khăn sữa', 'Cái', '7.5', '20000', '150000']);
  await chon('Trạng thái').selectOption({ label: 'Chờ duyệt / chờ nhận' });
  await apDung.click();
  await expect(hang).toContainText([so[2]!]);
  await chon('Trạng thái').selectOption({ label: 'Đã duyệt nhận' });
  await chon('Hướng').selectOption({ label: 'Nhập kho' });
  await apDung.click();
  await expect(page.getByText('Không có phiếu chuyển kho trong khoảng đã chọn.')).toBeVisible();
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('alert')).toHaveText('Không có dòng nào để xuất.');
  await chon('Chi nhánh').selectOption('CNM');
  await expect(hang).toHaveCount(2);
  await expect(hang.first()).toContainText('CNL (KL)');
  await page.getByLabel('Từ ngày').fill('05/02/2099');
  await page.getByLabel('Từ ngày').press('Tab');
  await expect(apDung).toBeDisabled();
  await hang.first().click();
  await expect(dialog(page)).toContainText(so[1]!);
});
