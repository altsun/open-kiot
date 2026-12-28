// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — E2E màn Đơn online trên API + PostgreSQL thật. Bot là phần giả lập của bài: việc phía khách ghi thẳng vào CSDL thử, không nối bot thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, open } from './mau';

const BOT = 9001;
test.beforeAll(async () => { await query("UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'OLA' THEN 'CNOA' ELSE 'CNOB' END WHERE tenant_id = 9001 AND code IN ('OLA', 'OLB')"); });
const vao = async (p: Page, quay: 'OLA' | 'OLB', email?: string) => { await open(p, quay, email); await p.goto('/#/don-online'); await expect(p.getByLabel('Tìm đơn')).toBeVisible(); };
/** Đơn bot giả lập gửi. */
const don = async (o: { code: string; phone: string; address?: string; branch?: string; waiting?: boolean; status?: string }) => String((await query(`INSERT INTO kiot_online_order (tenant_id, code, chi_nhanh, waiting, source, external_ref, customer_name, phone, address, ship_fee, lines, status, page_name, created_by)
  VALUES ($1, $2, $3, $4, 'FB', $2 || '-x', 'Chị Mai', $5, $6, 30000, $7::jsonb, $8, 'Page Thử', 'bot') RETURNING id::text`, [BOT, o.code, o.branch ?? 'CNOA', o.waiting ?? false, o.phone, o.address ?? '12 Lê Lợi', JSON.stringify([{ sku: HANG.khan.sku, name: HANG.khan.name, unit: HANG.khan.unit, qty: '2', price: '30000' }]), o.status ?? 'new']))[0]!.id);
const khach = (id: string, kind: string, data: object) => query(`INSERT INTO kiot_online_event (tenant_id, online_id, kind, side, data, actor, actor_name) VALUES ($1, $2, $3, 'bot', $4::jsonb, 'bot', 'Bot')`, [BOT, id, kind, JSON.stringify(data)]);
const hang = (p: Page, code: string) => p.getByTestId(`ol-${code}`);

test('đơn bot gửi: tạm tính theo giá cửa hàng, đi từng bước, khách không nhận thì tính bom', async ({ page }) => {
  await don({ code: 'OLTHU1', phone: '0911000001' });
  await vao(page, 'OLA');
  await expect(hang(page, 'OLTHU1')).toContainText('100.000'); // 2 × 35.000 + ship 30.000
  await expect(hang(page, 'OLTHU1')).toContainText('FB · Page Thử');
  await expect(hang(page, 'OLTHU1').getByRole('button', { name: 'Giao đi' })).toHaveCount(0);
  await hang(page, 'OLTHU1').getByRole('button', { name: 'Xác nhận đơn' }).click();
  await expect(page.getByRole('status')).toHaveText('Đơn OLTHU1: Đã xác nhận.');
  await hang(page, 'OLTHU1').getByRole('button', { name: 'OLTHU1' }).click();
  await expect(page.getByTestId('ol-hint')).toContainText('Soạn hàng, đưa cho người giao');
  await expect(page.getByTestId('ol-sum')).toContainText('100.000');
  await expect(page.getByText('Bot báo khách khác giá cửa hàng')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Giao đi' }).click();
  await expect(page.getByTestId('ol-hint')).toContainText('Giao xong');
  await expect(dialog(page).getByRole('button', { name: 'Sửa đơn' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Khách không nhận / Huỷ' }).click();
  const huy = page.getByRole('dialog', { name: 'Huỷ đơn OLTHU1' });
  await expect(huy.getByRole('button', { name: 'Khách huỷ', exact: true })).toHaveCount(0);
  await expect(huy.getByRole('button', { name: 'Huỷ đơn' })).toBeDisabled();
  await huy.getByRole('button', { name: 'Khách không nghe máy' }).click();
  await huy.getByRole('button', { name: 'Huỷ đơn' }).click();
  await expect(page.getByText('Lý do huỷ: Khách không nghe máy')).toBeVisible();
  await dialog(page).getByText('Đóng', { exact: true }).click();
  await page.getByRole('button', { name: 'Khách bom hàng' }).click();
  await expect(dialog(page).getByRole('row', { name: /0911000001/ })).toContainText('OLTHU1');
});

test('lập tay: chặn số điện thoại sai, chọn hàng từ danh mục, nhắc khách từng bom; sửa chỉ gửi phần đổi; hẹn lại', async ({ page }) => {
  const cu = await don({ code: 'OLBOM', phone: '0911000002', status: 'new' });
  await query("UPDATE kiot_online_order SET status = 'cancelled', cancel_kind = 'bom', cancel_reason = 'thử' WHERE id = $1", [cu]);
  await vao(page, 'OLA');
  await page.getByRole('button', { name: 'Lập đơn tay' }).click();
  const h = dialog(page);
  await h.getByLabel('Số điện thoại').fill('911');
  await expect(h.getByRole('alert')).toContainText('Số điện thoại 10–11 số');
  await h.getByLabel('Số điện thoại').fill('0911 000 002');
  await expect(h.getByRole('alert')).toContainText('Thêm ít nhất một mặt hàng');
  await h.getByRole('combobox').fill(HANG.sua.sku); await page.keyboard.press('Enter');
  await h.getByLabel(`Số lượng ${HANG.sua.name}`).fill('2');
  await h.getByRole('button', { name: 'Lập đơn tay' }).click();
  await expect(page.getByRole('status')).toContainText('SĐT 0911000002 đã bom hàng 1 lần.');
  const [o] = await query("SELECT id::text, code, source, lines->0->>'qty' AS qty FROM kiot_online_order WHERE phone = '0911000002' AND source = 'tay'");
  expect([o!.source, o!.qty]).toEqual(['tay', '2']);
  await hang(page, String(o!.code)).dblclick();
  await expect(page.getByTestId('ol-customer')).toContainText('Đã bom 1 lần');
  await dialog(page).getByRole('button', { name: 'Sửa đơn' }).click();
  const sua = page.getByRole('dialog', { name: `Sửa đơn ${o!.code}` });
  await expect(sua.getByRole('button', { name: 'Lưu sửa' })).toBeDisabled();
  await sua.getByLabel('Phí ship').fill('20.000');
  await sua.getByRole('button', { name: 'Lưu sửa' }).click();
  await expect(page.getByTestId('ol-sum')).toContainText('880.000');
  expect((await query("SELECT data->'changes' AS c FROM kiot_online_event WHERE online_id = $1 AND kind = 'updated'", [o!.id]))[0]!.c).toEqual({ ship_fee: { from: '0.00', to: '20000.00' } });
  await dialog(page).getByRole('button', { name: 'Hẹn lại' }).click();
  const hen = page.getByRole('dialog', { name: `Hẹn lại đơn ${o!.code}` });
  await hen.getByLabel('Giờ hẹn').fill('2020-01-01T08:00');
  await expect(hen.getByRole('alert')).toContainText('Giờ hẹn phải sau lúc này');
  await hen.getByLabel('Giờ hẹn').fill('2099-12-31T08:00');
  await hen.getByRole('button', { name: 'Hẹn lại' }).click();
  await expect(page.getByTestId('ol-detail')).toContainText('Hẹn 08:00 31/12');
});

test('khách phản hồi: dấu đỏ, lọc, mở ra là đã xem; duyệt yêu cầu, xử lý khiếu nại, nhắn câu mẫu', async ({ page }) => {
  const id = await don({ code: 'OLTHU3', phone: '0911000003', status: 'shipping' });
  await khach(id, 'request', {});
  await query(`INSERT INTO kiot_online_request (tenant_id, online_id, kind, payload) VALUES (9001, $1, 'update', '{"address":"99 Trần Phú"}')`, [id]);
  await query(`INSERT INTO kiot_online_complaint (tenant_id, online_id, kind, content) VALUES (9001, $1, 'late', 'Chờ lâu quá')`, [id]);
  await query(`INSERT INTO kiot_online_message (tenant_id, online_id, message_ref, sent_at, sender, text) VALUES (9001, $1, 'm1', now(), 'customer', 'Giao giúp em sớm')`, [id]);
  await query(`UPDATE kiot_online_order SET payment_notice = '{"amount":"90000","reference":"FT99","method":"transfer","note":"","file_id":null,"at":"2026-12-27T01:00:00Z"}' WHERE id = $1`, [id]);
  await vao(page, 'OLA');
  await expect(hang(page, 'OLTHU3')).toContainText('Khách xin sửa / huỷ');
  await page.getByLabel('Trạng thái').selectOption('attention');
  await expect(hang(page, 'OLTHU3')).toBeVisible();
  await expect(hang(page, 'OLTHU3')).toContainText('1 yêu cầu chờ duyệt');
  await hang(page, 'OLTHU3').getByRole('button', { name: 'Chi tiết' }).click();
  const d = page.getByTestId('ol-detail');
  await expect(d).toContainText('Giao giúp em sớm'); await expect(page.getByTestId('ol-paid')).toContainText('90.000'); await expect(page.getByTestId('ol-paid')).toContainText('FT99');
  await expect.poll(async () => (await query('SELECT seen_event_id > 0 AS seen FROM kiot_online_order WHERE id = $1', [id]))[0]!.seen).toBe(true);
  await expect(d).toContainText('Xin sửa địa chỉ: 99 Trần Phú');
  await d.getByRole('button', { name: 'Duyệt' }).click();
  await expect(page.getByTestId('ol-customer').locator('..')).toContainText('99 Trần Phú');
  await expect(d.getByRole('button', { name: 'Xong' })).toBeDisabled();
  await d.getByLabel('Kết quả xử lý').fill('đã xin lỗi khách');
  await d.getByRole('button', { name: 'Xong' }).click();
  await expect(d).toContainText('Kết quả xử lý: đã xin lỗi khách');
  await d.getByRole('button', { name: 'Hết một mặt hàng' }).click();
  await expect(page.getByTestId('ol-notice')).toHaveCount(0);
  await d.getByLabel('Mặt hàng hết').selectOption(HANG.khan.name);
  await expect(page.getByTestId('ol-notice')).toContainText(`sản phẩm ${HANG.khan.name} hiện tạm hết hàng`);
  await d.getByRole('button', { name: 'Gửi cho khách' }).click();
  await expect.poll(async () => (await query("SELECT count(*)::int AS n FROM kiot_online_event WHERE online_id = $1 AND kind = 'shop_notice'", [id]))[0]!.n).toBe(1);
});

test('chia đơn: thu ngân không có nút; quản lý chia rồi cửa hàng kia mới thấy; bật tự chia', async ({ page, browser }) => {
  await don({ code: 'OLCHIA', phone: '0911000004', branch: '', waiting: true });
  await vao(page, 'OLB');
  await expect(page.getByRole('button', { name: 'Đơn chờ chia' })).toHaveCount(0);
  await expect(page.getByText('Không có đơn online nào.')).toBeVisible();
  const ql = await browser.newPage();
  await vao(ql, 'OLB', 'quan-ly@vi-du.test');
  await ql.getByRole('button', { name: 'Đơn chờ chia' }).click();
  const w = ql.getByTestId('ol-w-OLCHIA');
  await expect(w.getByRole('button', { name: 'Chia đơn' })).toBeDisabled();
  await w.getByLabel('Cửa hàng nhận đơn').selectOption('CNOB');
  await w.getByRole('button', { name: 'Chia đơn' }).click();
  await expect(w).toHaveCount(0);
  await dialog(ql).getByRole('checkbox').click(); // ô chỉ đổi khi máy chủ đã ghi
  await expect(dialog(ql).getByText(/Quản lý bật lúc/)).toBeVisible();
  await dialog(ql).getByRole('checkbox').click();
  await expect(dialog(ql).getByRole('checkbox')).not.toBeChecked();
  await dialog(ql).getByText('Đóng', { exact: true }).click();
  await expect(hang(ql, 'OLCHIA')).toBeVisible();
  await ql.close();
});

test('bot gửi đơn kèm ảnh: khách phản hồi thì báo ngay, xem được ảnh; tìm, lọc, đơn đến lấy', async ({ page, request }) => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, 'bot-gia@vi-du.test', 'Bot giả lập', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`);
  const bot = await client(request, 'bot-gia@vi-du.test'), data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const hoi = (code: string, id: string, text: string) => bot(`/api/v1/kiot/don-online/bot/don/${code}/hoi-thoai`, { event_id: `e-${id}`, messages: [{ id, at: '2026-12-27T01:00:00Z', text, file: { data } }] });
  const gui = async (ref: string, phone: string) => String(((await bot('/api/v1/kiot/don-online/bot/don', { external_ref: ref, source: 'zalo', branch: 'CNOA', customer_name: 'Anh Bình', phone, address: '', lines: [{ sku: HANG.khan.sku, name: HANG.khan.name, unit: HANG.khan.unit, qty: '1', price: '35000' }] })).order as unknown as { code: string }).code);
  const a = await gui('z-1', '0911000005');
  await vao(page, 'OLA');
  await expect(hang(page, a)).toContainText('Khách đến lấy');
  await hoi(a, 'h1', 'Em gửi ảnh ạ');
  await bot(`/api/v1/kiot/don-online/bot/don/${a}/chuyen-khoan`, { event_id: 'e-ck', amount: '35000', reference: 'FT77', file: { data } });
  const lam = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await lam(); // mở lại tab thì tải ngay, không chờ đủ 30 giây
  await expect(page.getByRole('status').filter({ hasText: 'Khách vừa phản hồi thêm đơn.' })).toBeVisible();
  await page.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(page.getByLabel('Trạng thái')).toHaveValue('feedback');
  await hang(page, a).dblclick();
  await page.getByTestId('ol-detail').getByRole('button', { name: 'Xem ảnh chuyển khoản' }).click();
  await page.locator('.ol-talk').getByRole('button', { name: /^Xem / }).click();
  await expect(page.getByTestId('ol-detail').locator('img')).toHaveCount(2);
  for (const i of [0, 1]) await expect(page.getByTestId('ol-detail').locator('img').nth(i)).toHaveJSProperty('naturalWidth', 1);
  await dialog(page).getByText('Đóng', { exact: true }).click();
  await expect(page.getByText('Không có đơn online nào.')).toBeVisible(); // đã xem thì hết phản hồi
  await page.getByLabel('Trạng thái').selectOption('any');
  for (const chu of [a, '0911000005', 'Anh Bình', `${HANG.khan.name} `.trim()]) { await page.getByLabel('Tìm đơn').fill(chu); await expect(hang(page, a)).toBeVisible(); }
  await page.getByLabel('Tìm đơn').fill('không có đơn này');
  await expect(page.getByText('Không có đơn online nào.')).toBeVisible();
  await page.getByLabel('Tìm đơn').fill('');
  for (const [loc, co] of [['new', true], ['confirmed', false], ['shipping', false], ['done', false], ['cancelled', false], ['attention', false], ['open', true]] as const) { await page.getByLabel('Trạng thái').selectOption(loc); await expect(hang(page, a)).toHaveCount(co ? 1 : 0); }
  const b = await gui('z-2', '0911000006');
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(hang(page, b)).toBeVisible();
});
