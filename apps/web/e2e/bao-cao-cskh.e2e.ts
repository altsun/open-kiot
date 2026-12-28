// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:37 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-3 — E2E Sổ chăm sóc khách hàng và Chính sách bán hàng trên API + PostgreSQL thật; chương trình chỉ chạy ở chi nhánh CNBC và được lưu trữ khi xong.
import { expect, test } from '@playwright/test';
import { baoCao, chan, gieo, NGAY } from './bao-cao-mau';
import { query } from './csdl';
import { btn, cells, file, line } from './kho-mau';
import { client, dialog } from './mau';

const D0 = NGAY(0), vnNgan = (d: string) => d.split('-').reverse().slice(0, 2).join('/'), ids: string[] = [];
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => { if ((await query("SELECT 1 FROM cc_items WHERE code = '0BC1'")).length === 0) await gieo(request); });
test.afterAll(async ({ request }) => { const post = await client(request); for (const id of ids) await post(`/api/v1/kiot/khuyen-mai/${id}/luu-tru`, {}); });

test('sổ chăm sóc khách hàng: mặc định hôm nay, đủ cột, số khách và tổng số lượng; lọc cột; làm mới; Excel theo ô lọc; bấm dòng xem đơn', async ({ page }) => {
  await query("INSERT INTO kiot_khach (tenant_id, code, name, phone, address, birthday, created_by, updated_by, updated_by_name) VALUES (9001, '0955000077', 'Chị Bưởi', '0955000077', '5 Hàng Bài', '1990-02-28', 'e2e', 'e2e', 'e2e') ON CONFLICT (tenant_id, code) DO UPDATE SET address = excluded.address, birthday = excluded.birthday");
  await query("SET session_replication_role = replica; UPDATE kiot_sale SET partner_code = '0955000077' WHERE tenant_id = 9001 AND partner_phone = '0955000077'; SET session_replication_role = DEFAULT");
  await baoCao(page, 'Sổ chăm sóc khách hàng');
  await expect(page.locator('.st-table thead tr').first().locator('th')).toHaveText(['STT', 'Phiếu bán hàng', 'Ngày', 'Mã hàng', 'Tên hàng', 'Số lượng', 'ĐVT CB', 'Tên khách hàng', 'Điện thoại', 'Địa chỉ', 'Ngày sinh', 'Ghi chú']);
  await expect(line(page)).toHaveCount(3);
  await expect(page.getByTestId('bc-people')).toHaveText('1 khách hàng');
  await expect(chan(page).nth(5)).toHaveText('5');
  expect((await cells(page, '0BC2')).slice(3)).toEqual(['0BC2', 'Mũ vải', '3', 'Cái', 'Chị Bưởi', '0955000077', '5 Hàng Bài', '28/02/1990', '']);
  const hoi = page.waitForResponse((r) => r.url().includes('/bao-cao/cham-soc-khach') && r.ok());
  await btn(page, 'Làm mới').click(); await hoi;
  await page.getByLabel('Lọc Địa chỉ').fill('hang bai');
  await expect(line(page)).toHaveCount(1);
  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows.length, x.rows[1]!.slice(3, 6), x.rows[2]!.slice(1, 6)]).toEqual([`so-cham-soc-khach-hang-${D0}-${D0}.xls`, 3, ['0BC2', 'Mũ vải', '3'], ['Tổng 1 dòng', '', '', '', '3']]);
  await line(page).click();
  await expect(dialog(page)).toContainText('Mũ vải');
});

test('chính sách bán hàng: thẻ chương trình đang chạy, tìm, mở chi tiết bằng chuột và bàn phím, báo chương trình lỗi, làm mới, Excel', async ({ page, request }) => {
  const post = await client(request), hang = Object.fromEntries((await query("SELECT code, id FROM cc_items WHERE code LIKE '0BC%'")).map((r) => [r.code, String(r.id)]));
  const tao = async (code: string, name: string, kind: string, rules: object[], them: object = {}) => { const r = await post('/api/v1/kiot/khuyen-mai', { code, name, kind, rules, active: true, allow_stack: false, auto_apply: false, branches: ['CNBC'], ...them }); ids.push(String(r.id)); return String(r.id); };
  await tao('BCGIAM', 'Giảm áo len', 'percent', [{ type: 'percent', item_id: hang['0BC1'], pct: '12.5', min_qty: 2 }], { priority: 1, allow_stack: true, end_at: new Date(`${NGAY(-2)}T23:59:00+07:00`).toISOString(), options: { weekdays: [1, 2, 3, 4, 5, 6, 7], time_start: '08:00', time_end: '21:00', min_order_total: '200000' } });
  await tao('BCTANG', 'Mua mũ tặng kẹo', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: hang['0BC2'], qty: '2' }], gifts: [{ item_id: hang['0BC3'], qty: 1 }] }], { priority: 2, options: { birthday: 'month' } });
  await tao('BCMAI', 'Chưa tới ngày', 'percent', [{ type: 'percent', item_id: hang['0BC1'], pct: '5' }], { start_at: new Date(`${NGAY(-1)}T00:00:00+07:00`).toISOString() });
  await baoCao(page);
  await page.getByRole('navigation', { name: 'Các báo cáo' }).getByRole('link', { name: 'Chính sách bán hàng' }).click();
  const the = page.getByRole('article').or(page.getByRole('button', { name: /^Xem chi tiết/ })), dem = page.getByTestId('cs-count');
  await expect(dem).toHaveText('2 chương trình đang chạy');
  const giam = page.getByRole('button', { name: 'Xem chi tiết Giảm áo len' }), tang = page.getByRole('button', { name: 'Xem chi tiết Mua mũ tặng kẹo' });
  for (const chu of ['Giảm %', 'BCGIAM', 'Áo len bé', '0BC1', 'Từ 2: −12,5%', `đến ${vnNgan(NGAY(-2))} · còn 2 ngày`, 'Sắp hết hạn', 'Đơn từ 200.000', '08:00–21:00 · T2, T3, T4, T5, T6, T7, CN', 'Áp đồng thời với chương trình khác']) await expect(giam).toContainText(chu);
  for (const chu of ['Mua X tặng Y', 'Mua 2 × Mũ vải 0BC2 → Tặng 1 × Kẹo dừa 0BC3', 'Không thời hạn', 'Khách trong tháng sinh nhật', 'Áp riêng']) await expect(tang).toContainText(chu);

  const tim = page.getByRole('searchbox', { name: 'Tìm chính sách' });
  for (const [q, n] of [['keo dua', 1], ['0bc1', 1], ['bctang', 1], ['CNBC', 2]] as const) { await tim.fill(q); await expect(the).toHaveCount(n); }
  await tim.fill('không có'); await expect(page.locator('main')).toContainText('Không có chương trình đang chạy phù hợp.');
  await btn(page, 'Xuất Excel').click(); await expect(page.getByRole('status')).toHaveText('Không có chính sách nào để xuất.');
  await tim.fill('');

  await giam.click();
  await expect(dialog(page)).toContainText('Áo len bé'); await expect(dialog(page)).toContainText('Từ 2: −12,5%'); await expect(dialog(page)).toContainText('Chi nhánh CNBC');
  await dialog(page).getByRole('button', { name: 'Đóng' }).last().click(); await expect(dialog(page)).toHaveCount(0);
  for (const phim of ['Enter', 'Space']) { await tang.focus(); await page.keyboard.press(phim); await expect(dialog(page)).toContainText('Kẹo dừa'); await page.keyboard.press('Escape'); await expect(dialog(page)).toHaveCount(0); }

  const x = await file(page, 'Xuất Excel');
  expect([x.name.startsWith(`chinh-sach-ban-hang-${D0}`), x.rows[1]!.slice(1, 12)]).toEqual([true, ['BCGIAM', 'Giảm áo len', 'Giảm %', '0BC1: Từ 2: −12,5%', '', 'x', 'x', 'x', 'x', '200000', 'Chi nhánh CNBC']]);
  await query(`UPDATE kiot_khuyen_mai SET rules = '[{"type":"la"}]' WHERE id = '${ids[1]}'`);
  await btn(page, 'Làm mới').click();
  await expect(tang).toContainText('Không đọc được nội dung chương trình. Báo quản lý xem lại.');
  await expect(giam).toContainText('Từ 2: −12,5%');
});
