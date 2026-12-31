// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:52 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — đi lại bằng đầu trang như người dùng: mở nhóm rồi bấm mục; Bán hàng và Đơn online chỉ có ở tab ghim.
import { expect, type Locator, type Page } from '@playwright/test';

const CHI_TAB = ['Bán hàng', 'Đơn online'];
export const thanhNhom = (p: Page) => p.getByRole('navigation', { name: 'Màn hình' }).filter({ visible: true });
/** Nút của một nhóm: Tổng quan, Kho, Quỹ - Ngân hàng, Báo cáo, Thiết lập. */
export const nhom = (p: Page, ten: string) => thanhNhom(p).getByRole('button', { name: new RegExp(`^${ten}( |$)`) });
const lien = (p: Page, ten: string) => p.locator('a').filter({ has: p.locator('span').filter({ hasText: new RegExp(`^${ten}$`) }) });
/** Một mục trên menu, tìm cả khi nhóm đang đóng: mục bị ẩn theo quyền thì KHÔNG có phần tử nào. */
export const muc = (p: Page, ten: string) => thanhNhom(p).locator(lien(p, ten));
export const tabGhim = (p: Page, ten: string) => p.getByRole('tablist', { name: 'Trang đang mở' }).getByRole('tab', { name: new RegExp(`^${ten}( |$)`) });
/** Nhóm đang đóng thì mở rồi trả về mục, để xem và bấm. */
export async function moMuc(p: Page, ten: string, timeout?: number): Promise<Locator> {
  const x = muc(p, ten);
  await expect(x).toHaveCount(1, { timeout });
  const nut = thanhNhom(p).locator('.ks-menu').filter({ has: lien(p, ten) }).locator('.ks-menu-btn');
  if ((await nut.getAttribute('aria-expanded', { timeout })) !== 'true') await nut.click({ timeout });
  await expect(x).toBeVisible({ timeout });
  return x;
}
/** `timeout`: mỗi bước chờ tối đa bấy nhiêu; bỏ trống thì theo mặc định. */
export async function toi(p: Page, ten: string, timeout?: number) {
  if (CHI_TAB.includes(ten)) await tabGhim(p, ten).click({ timeout });
  else await (await moMuc(p, ten, timeout)).click({ timeout });
}
/** Đang đứng ở màn `ten`: đúng một mục sáng trên menu, hoặc tab ghim đang chọn. */
export async function dangO(p: Page, ten: string, loi?: string) {
  if (CHI_TAB.includes(ten)) await expect(tabGhim(p, ten), loi).toHaveAttribute('aria-selected', 'true');
  else await expect(thanhNhom(p).locator('a[aria-current="page"] > span'), loi).toHaveText([ten]);
}
