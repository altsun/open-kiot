// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:56 PM Johnny Chu - Chu Hoàng Anh] L1-DUYET-NHOM — E2E duyệt hàng theo nhóm ở màn bán trên API + PostgreSQL thật: cây nhóm, bộ lọc, bấm món là vào giỏ, món hết hàng thì báo, mất mạng thì thử lại.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG_RIENG, dialog, open, row, search } from './mau';

const { DUYET_1: A, DUYET_2: B } = HANG_RIENG;
const gan = (sku: string, nhom: string) => query("UPDATE cc_items SET category_id = (SELECT id FROM cc_categories WHERE tenant_id = 9001 AND kind = 'group' AND code = $2) WHERE tenant_id = 9001 AND code = $1", [sku, nhom]);
test.beforeAll(async () => {
  await query("INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES (9001, 'group', 'DNCHA', 'Đồ chơi gỗ', 'e2e')");
  await query("INSERT INTO cc_categories (tenant_id, kind, code, name, parent_id, created_by) SELECT 9001, 'group', 'DNCON', 'Xếp hình', id, 'e2e' FROM cc_categories WHERE tenant_id = 9001 AND code = 'DNCHA'");
  await gan(A.sku, 'DNCHA'); await gan(B.sku, 'DNCON');
});
test.afterAll(() => query('UPDATE cc_items SET category_id = NULL WHERE tenant_id = 9001 AND code = ANY($1)', [[A.sku, B.sku]]));

test('duyệt nhóm: nhóm cha gồm nhóm con, bấm món thì vào giỏ và hộp vẫn mở, hết hàng thì báo; phím bán hàng không chạy sau hộp; đóng hộp thì con trỏ về ô tìm', async ({ page }) => {
  await open(page, 'DUYETNHOM');
  await page.getByRole('button', { name: 'Duyệt nhóm' }).click();
  const box = dialog(page), nhom = box.getByRole('navigation', { name: 'Nhóm hàng' }), mon = box.getByRole('list', { name: 'Hàng của nhóm' }).getByRole('listitem');
  await expect(box.getByRole('button', { name: 'Chiến lược', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await nhom.getByRole('button', { name: 'Đồ chơi gỗ' }).click();
  await expect(box).toContainText('Không có hàng chiến lược ở nhóm này');
  await box.getByRole('button', { name: 'Tất cả', exact: true }).click();
  await expect(mon).toHaveCount(2);
  await expect(mon.first()).toContainText(A.name); // tồn nhiều đứng trước
  await expect(mon.first()).toContainText('120.000 / Bộ');
  await nhom.getByRole('button', { name: 'Xếp hình' }).click();
  await expect(mon).toHaveCount(1);
  await expect(mon).toContainText(B.name);
  await expect(mon).toContainText('Tồn 1');
  await mon.getByRole('button').click();
  await expect(mon.getByRole('button')).toHaveAttribute('data-in-cart', 'true');
  await page.keyboard.press('F7');
  await expect(box).toHaveCount(1); // hộp thanh toán không mở chồng lên
  await mon.getByRole('button').click();
  await expect(box.getByRole('alert')).toContainText(B.name); // tồn 1, giỏ đã giữ 1
  await nhom.getByRole('button', { name: 'Đồ chơi gỗ' }).click();
  await mon.filter({ hasText: A.name }).getByRole('button').click();
  await expect(box.getByRole('alert')).toHaveCount(0);
  await box.getByRole('button', { name: 'Xong' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(search(page)).toBeFocused();
  await expect(row(page, A.name)).toHaveCount(1);
  await expect(row(page, B.name).getByLabel(/Số lượng/)).toHaveValue('1');
  await expect(page.getByTestId('total')).toHaveText('210.000');
});

test('Bán chạy và Tồn lâu có mốc riêng; mất mạng thì báo và thử lại được', async ({ page }) => {
  await open(page, 'DUYETNHOM');
  await page.getByRole('button', { name: 'Duyệt nhóm' }).click();
  const box = dialog(page), moc = box.getByRole('group', { name: 'Mốc thời gian' }), mon = box.getByRole('listitem');
  await box.getByRole('button', { name: 'Đồ chơi gỗ' }).click();
  await expect(moc).toHaveCount(0);
  await box.getByRole('button', { name: 'Bán chạy' }).click();
  await expect(moc.getByRole('button')).toHaveText(['Hôm nay', '3 ngày', '7 ngày', '30 ngày']);
  await expect(moc.getByRole('button', { name: 'Hôm nay' })).toHaveAttribute('aria-pressed', 'true');
  await expect(box).toContainText('Không có mặt hàng nào');
  await box.getByRole('button', { name: 'Tồn lâu' }).click();
  await expect(moc.getByRole('button')).toHaveText(['3 ngày', '1 tuần']);
  await expect(mon).toHaveCount(2);
  await expect(mon.first()).toContainText('lâu chưa bán');
  await page.route('**/kiot/ban-hang/theo-nhom*', (r) => r.abort());
  await moc.getByRole('button', { name: '1 tuần' }).click();
  await expect(box).toContainText('Mất kết nối máy chủ');
  await page.unroute('**/kiot/ban-hang/theo-nhom*');
  await box.getByRole('button', { name: 'Thử lại' }).click();
  await expect(mon).toHaveCount(2);
});
