// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:45 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — E2E màn Tổng quan (Thống kê bán hàng) trên API + PostgreSQL thật; dùng dữ liệu của nhóm màn Báo cáo.
import { expect, test, type Page } from '@playwright/test';
import { chan, gieo, khoang, NGAY, vn } from './bao-cao-mau';
import { query } from './csdl';
import { btn, cells, file, line } from './kho-mau';
import { open, vaoChiNhanh } from './mau';

const D1 = NGAY(1), D0 = NGAY(0), khoi = (p: Page, name: string) => p.getByRole('region', { name, exact: true });
const o = (p: Page) => p.locator('.bc-stats > div'), tien = (p: Page, name: string) => khoi(p, name).getByRole('row');
test.beforeAll(async ({ request }) => {
  if ((await query("SELECT 1 FROM cc_items WHERE code = '0BC1'")).length === 0) await gieo(request);
  // đơn hôm nay về một giờ cố định để biết trước giờ cao điểm
  await query("SET session_replication_role = replica; UPDATE kiot_sale s SET created_at = (s.business_date::text || ' 09:30+07')::timestamptz FROM kiot_quay q WHERE q.id = s.quay_id AND q.code = 'BCA' AND s.tenant_id = 9001; SET session_replication_role = DEFAULT");
});
async function tongQuan(p: Page) {
  await open(p, 'BCA');
  await p.getByRole('link', { name: 'Tổng quan', exact: true }).click();
  await vaoChiNhanh(p, 'CNBC', khoi(p, 'Kết quả bán hàng'));
}

test('mặc định hôm nay của chi nhánh: bốn ô số, hai bảng tiền; đổi khoảng ngày; làm mới tải lại cả kỳ so; khoảng sai thì báo', async ({ page }) => {
  await tongQuan(page);
  await expect(page.getByLabel('Từ ngày')).toHaveValue(vn(D0));
  await expect(o(page)).toHaveText(['Số đơn2', 'Khuyến mãi0', /^Thuế GTGT12\.000$/, 'Phiếu hoàn1']);
  await expect(tien(page, 'Kết quả bán hàng')).toHaveText(['Tổng tiền bán hàng162.000', 'Trừ hàng trả lại (1 phiếu)−90.000', 'Tổng doanh thu72.000']);
  await expect(tien(page, 'Tiền thanh toán')).toHaveText(['Tiền mặt đã thu50.000', 'Chuyển khoản đã thu12.000', 'Ghi nợ (chưa thu)100.000', 'Trừ tiền đã trả khách−90.000', 'Tiền thực nhận-28.000']);
  await khoang(page, D1, D0);
  await expect(o(page).first()).toHaveText('Số đơn3');
  await expect(tien(page, 'Kết quả bán hàng').last()).toHaveText('Tổng doanh thu252.000');
  const hoi: string[] = []; page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.endsWith('/bao-cao/tong-quan')) hoi.push(u.searchParams.get('to')!); });
  await btn(page, 'Làm mới').click();
  await expect.poll(() => hoi.length).toBe(2); expect(hoi).toContain(D0);
  await khoang(page, NGAY(92), D0);
  await expect(page.getByRole('alert')).toHaveText('Khoảng ngày tối đa 92 ngày (đang chọn 93 ngày). Thu hẹp khoảng ngày để xem báo cáo.');
});

test('khung giờ: đủ 24 cột, giờ cao điểm, trỏ hoặc dùng bàn phím xem số đơn và doanh thu; ngày không bán thì báo chưa có đơn', async ({ page }) => {
  await tongQuan(page);
  const gio = khoi(page, 'Khung giờ đông khách'), cot = gio.getByRole('listitem');
  await expect(gio).toContainText('Giờ cao điểm: 09:00–10:00 (2 đơn)');
  await expect(cot).toHaveCount(24);
  await cot.nth(9).hover();
  await expect(gio.locator('.bc-hour-says')).toHaveText('09:00–10:00 · 2 đơn · 162.000');
  await cot.nth(8).focus();
  await expect(gio.locator('.bc-hour-says')).toHaveText('08:00–09:00 · 0 đơn · 0');
  await khoang(page, NGAY(60), NGAY(60));
  await expect(gio).toContainText('Chưa có đơn hàng trong khoảng thời gian đã chọn.');
  await expect(gio).toContainText('Giờ cao điểm: Chưa có dữ liệu');
});

test('theo kênh so với kỳ trước, chọn kỳ so giữ trên địa chỉ; kỳ so lỗi thì báo và vẫn xem được', async ({ page }) => {
  await tongQuan(page);
  const kenh = khoi(page, 'Theo kênh'), so = kenh.getByLabel('So với');
  await expect(so.locator('option')).toHaveText(['Cùng kỳ tháng trước', 'Kỳ liền trước', 'Cùng kỳ năm trước']);
  await expect(kenh.getByRole('listitem')).toHaveCount(1);
  await expect(kenh.getByRole('listitem')).toContainText('72.000 · 100%');
  await expect(kenh.getByRole('listitem')).toContainText('2 đơn · TB 81.000 · trả 90.000');
  await expect(kenh.getByRole('listitem')).toContainText('kỳ so 0 mới');
  await so.selectOption('Kỳ liền trước');
  await expect(kenh).toContainText(`Kỳ so: ${vn(D1)} – ${vn(D1)}.`);
  await expect(kenh.getByRole('listitem')).toContainText('kỳ so 180.000 ↓ 60%');
  await page.reload();
  await expect(so).toHaveValue('prev');
  await page.route(`**/bao-cao/tong-quan*to=${D1}*`, (r) => r.abort('connectionreset'));
  await btn(page, 'Làm mới').click();
  await expect(kenh.getByRole('alert')).toHaveText('Không tải được số liệu kỳ so. Bấm Làm mới để thử lại.');
  await expect(tien(page, 'Kết quả bán hàng').last()).toHaveText('Tổng doanh thu72.000');
});

test('thống kê sản phẩm lọc theo cột và xuất Excel; bảng chương trình khuyến mãi', async ({ page }) => {
  await query(`INSERT INTO kiot_khuyen_mai (id, tenant_id, code, name, kind, rules, active, created_by, updated_by) VALUES ('01ARZ3NDEKTSV4RRFFQ69G5TQ1', 9001, 'TQKM', 'Giảm mũ', 'percent', '[{"type":"la"}]', false, 'e2e', 'e2e') ON CONFLICT DO NOTHING`);
  await query(`INSERT INTO kiot_sale_khuyen_mai (tenant_id, sale_id, line_key, program_id, program_code, program_name, discount) SELECT 9001, l.sale_id, l.line_key, '01ARZ3NDEKTSV4RRFFQ69G5TQ1', 'TQKM', 'Giảm mũ', 5000 FROM kiot_sale_line l JOIN cc_items i ON i.id = l.item_id WHERE l.tenant_id = 9001 AND i.code = '0BC2' ON CONFLICT DO NOTHING`);
  await tongQuan(page);
  await expect(khoi(page, 'Chương trình khuyến mãi').getByRole('row')).toHaveText(['Chương trìnhĐơnTiền giảmQuà', 'Giảm mũ TQKM15.000']);
  const sp = khoi(page, 'Thống kê sản phẩm');
  await expect(line(page)).toHaveCount(3);
  expect(await cells(page, '0BC2')).toEqual(['1', 'Mũ vải', '0BC2', '3', '150.000']);
  await expect(chan(page)).toHaveText(['', '3 mặt hàng', '', '5', '162.000']);
  await page.getByLabel('Lọc Tên hàng').fill('keo');
  await expect(line(page)).toHaveCount(1);
  const x = await file(page, 'Xuất Excel');
  expect([x.name.startsWith(`thong-ke-san-pham-${D0}-${D0}`), x.rows]).toEqual([true, [['STT', 'Tên hàng', 'Mã hàng', 'Số lượng', 'Doanh thu'], ['1', 'Kẹo dừa', '0BC3', '1', '12000'], ['', 'Tổng 1 mặt hàng', '', '1', '12000']]]);
  await page.getByLabel('Lọc Tên hàng').fill('zzz');
  await btn(page, 'Xuất Excel').click();
  await expect(sp.getByRole('status')).toHaveText('Không có mặt hàng nào để xuất.');
});
