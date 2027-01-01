// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:19 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — E2E màn Sắp xếp kệ kiểm kho trên API + PostgreSQL thật: dựng từ nhóm hàng, nút và kéo thả, tệp Excel, mẫu chi nhánh khác, lưu, xoá, hỏi khi chưa lưu.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { btn, file, kho } from './kho-mau';
import { client, dialog } from './mau';
import { XLS_EXCEL95, XLS_KE } from '../test/xls-mau';
import { xlsxOf } from '../test/xlsx-mau';
import { toi } from './menu';

const ke = (p: Page, ten: string) => p.getByRole('region', { name: ten, exact: true });
const ma = async (p: Page) => p.locator('.st-shelf').evaluateAll((l) => l.map((s) => [s.querySelector('input')?.value ?? '(chưa xếp)', ...[...s.querySelectorAll('td:nth-child(3)')].map((x) => x.textContent)].join(' ')));
const state = (p: Page) => p.getByTestId('ke-state');
const hop = (p: Page) => p.getByRole('alertdialog');
const luu = async () => (await query("SELECT shelves FROM kiot_ke_kiem WHERE tenant_id = 9001 AND chi_nhanh = 'CNS'"))[0]?.shelves;
const dongY = (p: Page, nut: string) => hop(p).getByRole('button', { name: nut, exact: true }).click();
const nhap = (p: Page, name: string, b: Uint8Array | string) => p.getByLabel('Chọn tệp Excel kệ').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(b) });
const vao = async (p: Page) => { await kho(p, 'Kệ kiểm kho', 'KEA', 'CNS'); await expect(state(p)).toBeVisible(); };

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => {
  const post = await client(request), id: Record<string, string> = {};
  for (const sku of ['0KE1', '0KE2', '0KE3', '0KE4']) { const d = await post('/api/v1/catalog/item', { code: sku, name: `Món ${sku}`, uom: 'Cái' }); id[sku] = String(d.item_id ?? d.id); }
  for (const [code, name, skus] of [['KEDC', 'Đồ chơi', ['0KE3']], ['KEBE', 'Áo bé', ['0KE1', '0KE2']]] as const) {
    await query(`WITH g AS (INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES (9001, 'group', $1, $2, 'e2e') RETURNING id) UPDATE cc_items SET category_id = (SELECT id FROM g) WHERE id = ANY($3)`, [code, name, skus.map((s) => id[s])]);
  }
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KS', lines: Object.values(id).map((item_id) => ({ item_id, counted: '5' })) });
  await post('/api/v1/kiot/ton-kho/ke', { chi_nhanh: 'CNT', shelves: [{ name: 'Tủ mẫu', skus: ['0KE4', 'CHUACO', '0KE1'] }] });
});

test('chưa cấu hình: bắt đầu từ nhóm hàng, mở kệ, đổi tên, đổi thứ tự, tách, chuyển, đưa lên đầu; lưu xong F5 vẫn đúng thứ tự', async ({ page }) => {
  await vao(page);
  await expect(state(page)).toContainText('chưa có cấu hình kệ');
  await expect(btn(page, 'Xoá cấu hình')).toHaveCount(0);
  await btn(page, 'Thêm kệ').click();
  await expect(dialog(page).getByLabel('Tên kệ mới')).toHaveValue('Kệ 1');
  await dialog(page).getByLabel('Tên kệ mới').fill('Quầy trước');
  await btn(page, 'Đồng ý').click();
  await btn(page, 'Lưu cấu hình').click();
  await expect(page.getByRole('alert')).toHaveText('Chưa có mã nào trong kệ để lưu.');
  await btn(page, 'Bắt đầu từ thứ tự hiện tại').click();
  await expect(hop(page)).toContainText('Thay toàn bộ danh sách đang sửa?');
  await dongY(page, 'Thay');
  expect(await ma(page)).toEqual(['Áo bé', 'Đồ chơi', 'Chưa phân nhóm']); // các kệ thu gọn sẵn
  await expect(state(page)).toHaveText(/3 kệ · 4 mã đã xếp \/ 4 mã của chi nhánh · Có thay đổi CHƯA LƯU/);
  await ke(page, 'Kệ Áo bé').getByRole('button', { name: 'Mở' }).click();
  await ke(page, 'Kệ Đồ chơi').getByRole('button', { name: 'Mở' }).click();
  await ke(page, 'Kệ Chưa phân nhóm').getByRole('button', { name: 'Mở' }).click();
  await expect(ke(page, 'Kệ Đồ chơi').locator('tbody td')).toHaveText(['≡', '3', '0KE3', 'Món 0KE3', '5', 'Chuyển kệ']); // số thứ tự chạy liền qua các kệ
  const ten = ke(page, 'Kệ Áo bé').getByLabel('Tên kệ');
  await ten.fill('Dãy A');
  await ten.press('Enter');
  await btn(page, 'Đưa kệ Đồ chơi lên').click();
  expect(await ma(page)).toEqual(['Đồ chơi 0KE3', 'Dãy A 0KE1 0KE2', 'Chưa phân nhóm 0KE4']);
  await btn(page, 'Đưa kệ Đồ chơi xuống').click();
  await btn(page, 'Đưa mã 0KE2 lên đầu kệ').click();
  await btn(page, 'Tách kệ mới từ mã 0KE1').click();
  await dialog(page).getByLabel('Tên kệ mới').fill('Dãy B');
  await btn(page, 'Đồng ý').click();
  expect(await ma(page)).toEqual(['Dãy A 0KE2', 'Dãy B 0KE1', 'Đồ chơi 0KE3', 'Chưa phân nhóm 0KE4']);
  await btn(page, 'Chuyển mã 0KE4 sang kệ khác').click();
  await expect(dialog(page).getByRole('button', { name: 'Chưa phân nhóm' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Dãy A' }).click();
  await ke(page, 'Kệ Dãy B').getByRole('button', { name: 'Thu gọn' }).click();
  await btn(page, 'Lưu cấu hình').click();
  await expect(page.getByRole('status')).toHaveText('Đã lưu cấu hình kệ.');
  await expect(state(page)).toContainText('Lưu lúc');
  await expect(state(page)).not.toContainText('CHƯA LƯU');
  expect(await luu()).toEqual([{ name: 'Dãy A', skus: ['0KE2', '0KE4'] }, { name: 'Dãy B', skus: ['0KE1'] }, { name: 'Đồ chơi', skus: ['0KE3'] }]);
  await page.reload();
  await expect(state(page)).toContainText('3 kệ · 4 mã đã xếp');
  expect(await ma(page)).toEqual(['Dãy A 0KE2 0KE4', 'Dãy B 0KE1', 'Đồ chơi 0KE3']);
});

test('kéo thả: đổi chỗ kệ, chèn mã trước một mã, sang kệ khác, từ khu chưa xếp vào kệ; xoá kệ có hỏi, mã về khu chưa xếp; tìm thì tô dòng khớp', async ({ page }) => {
  await vao(page);
  const nam = (ten: string) => page.getByLabel(ten, { exact: true });
  await nam('Kéo mã 0KE1').dragTo(page.locator('tr', { hasText: 'Món 0KE4' }));
  expect(await ma(page)).toEqual(['Dãy A 0KE2 0KE1 0KE4', 'Dãy B', 'Đồ chơi 0KE3']);
  await nam('Kéo mã 0KE3').dragTo(ke(page, 'Kệ Dãy B').getByText('Kéo mã vào đây'));
  await nam('Kéo kệ Đồ chơi').dragTo(ke(page, 'Kệ Dãy A').locator('header small'));
  expect(await ma(page)).toEqual(['Đồ chơi', 'Dãy A 0KE2 0KE1 0KE4', 'Dãy B 0KE3']);
  await btn(page, 'Xoá kệ Dãy A').click();
  await expect(hop(page)).toContainText('Các mã trong kệ chuyển về "Mã chưa xếp kệ".');
  await dongY(page, 'Xoá kệ');
  await expect(state(page)).toContainText('2 kệ · 1 mã đã xếp / 4 mã của chi nhánh · 3 mã chưa xếp, tự để cuối');
  const khu = ke(page, 'Mã chưa xếp kệ');
  await expect(khu.locator('tbody')).toHaveCount(0);
  await khu.getByRole('button', { name: 'Mở' }).click();
  expect((await ma(page)).at(-1)).toBe('(chưa xếp) 0KE1 0KE2 0KE4');
  await nam('Kéo mã 0KE2').dragTo(page.locator('tr', { hasText: 'Món 0KE3' }));
  expect(await ma(page)).toEqual(['Đồ chơi', 'Dãy B 0KE2 0KE3', '(chưa xếp) 0KE1 0KE4']);
  await page.setViewportSize({ width: 1200, height: 320 });
  await page.getByLabel('Tìm mã / tên trong danh sách').fill('mon 0ke4');
  await expect(page.locator('tr[data-hit]')).toHaveText(/0KE4/);
  await expect(page.locator('tr[data-hit]')).toBeInViewport();
  await khu.getByRole('button', { name: 'Thu gọn' }).click();
  await expect(khu.locator('tbody')).toHaveCount(0);
});

test('Excel: tệp mẫu có đủ mã; nhập .xlsx, .xls và .csv, bỏ mã trùng, giữ mã chưa có hàng; tệp sai thì báo và không đổi gì', async ({ page }) => {
  await vao(page);
  const mau = await file(page, 'Tải tệp mẫu Excel');
  expect([mau.name, mau.rows]).toEqual(['sap-xep-ke-kiem-kho.xls', [['Mã hàng', 'Tên hàng', 'Kệ'], ['0KE2', 'Món 0KE2', 'Dãy A'], ['0KE4', 'Món 0KE4', 'Dãy A'], ['0KE1', 'Món 0KE1', 'Dãy B'], ['0KE3', 'Món 0KE3', 'Đồ chơi']]]);
  const truoc = await ma(page);
  for (const [ten, b, bao] of [['anh.xlsx', new Uint8Array([0x89, 0x50, 0, 1]), 'Không đọc được tệp.'], ['cu.xls', XLS_EXCEL95, 'Tệp .xls này quá cũ hoặc có mật khẩu'], ['thieu.csv', 'Tên,Kệ\na,b', 'Không thấy cột "Mã hàng"'], ['trong.csv', 'Mã hàng\n', 'Tệp không có mã hàng nào.']] as const) {
    await nhap(page, ten, b);
    await expect(page.getByRole('alert')).toContainText(bao);
  }
  expect(await ma(page)).toEqual(truoc);
  await nhap(page, 'ke.xlsx', xlsxOf([['Mã hàng', 'Tên hàng', 'Kệ'], ['0KE3', '', 'Cửa vào'], ['LAKE9', 'Hàng sắp về', ''], ['0KE3', '', ''], ['0KE1', '', 'Trong cùng']]));
  await dongY(page, 'Thay');
  await expect(page.getByRole('status')).toContainText('Đã nhập 3 mã vào 2 kệ. Bỏ 1 dòng trùng mã. 1 mã chi nhánh chưa có hàng');
  expect(await ma(page)).toEqual(['Cửa vào 0KE3 LAKE9', 'Trong cùng 0KE1', '(chưa xếp)']);
  await expect(page.locator('tr', { hasText: 'LAKE9' })).toContainText('Hàng sắp về — (chi nhánh chưa có hàng mã này)');
  await nhap(page, 'ke.xls', XLS_KE);
  await dongY(page, 'Thay');
  await expect(page.getByRole('status')).toContainText('Đã nhập 3 mã vào 2 kệ.');
  expect(await ma(page)).toEqual(['Cửa vào 0KE2 0KE4', 'Trong cùng 0KE1', '(chưa xếp)']);
  await nhap(page, 'ke.csv', 'Mã hàng;Tên hàng\n0KE4;x\n0KE2;y');
  await dongY(page, 'Thay');
  await expect(page.getByRole('status')).toContainText('Đã nhập 2 mã vào 1 kệ.');
  expect(await ma(page)).toEqual(['Thứ tự kiểm 0KE4 0KE2', '(chưa xếp)']);
});

test('chưa lưu mà rời màn thì hỏi; bỏ thay đổi về bản đã lưu; lấy mẫu chi nhánh khác; lưu hỏng thì giữ bản đang sửa; xoá cấu hình có hỏi', async ({ page, request }) => {
  await vao(page);
  await btn(page, 'Đưa kệ Dãy B lên').click();
  await toi(page, 'Bán hàng'); // tab ghim: màn kệ vẫn mở nên không hỏi, quay lại thì bản đang sửa còn nguyên
  await expect(hop(page)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Kho', exact: true }).click();
  expect((await ma(page))[0]).toContain('Dãy B');
  await toi(page, 'Đơn hàng');
  await expect(hop(page)).toContainText('Rời màn khi chưa lưu?');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/kho\/ke$/);
  let hoi = 0;
  page.once('dialog', (d) => { hoi++; expect(d.type()).toBe('beforeunload'); void d.dismiss(); });
  await page.evaluate(() => location.reload()).catch(() => { /* nuot-loi: trình duyệt huỷ lượt tải lại vì người dùng chọn ở lại */ });
  await expect.poll(() => hoi).toBe(1);
  expect((await ma(page))[0]).toContain('Dãy B');
  await btn(page, 'Bỏ thay đổi').click();
  await dongY(page, 'Bỏ thay đổi');
  expect((await ma(page))[0]).toContain('Dãy A');

  await expect(page.getByLabel('Tham khảo chi nhánh khác')).toContainText('CNT: 3 mã / 1 kệ');
  await btn(page, 'Lấy mẫu').click();
  await dongY(page, 'Thay');
  await expect(page.getByRole('status')).toContainText('Đã lấy mẫu của CNT. 1 mã chi nhánh chưa có hàng');
  await expect(state(page)).toContainText('1 kệ · 2 mã đã xếp / 4 mã của chi nhánh · 2 mã chưa xếp');
  expect(((await luu()) as { name: string }[])[0]!.name).toBe('Dãy A'); // chưa lưu thì cấu hình chưa đổi
  // máy chủ từ chối hẳn thì báo lỗi, bản đang sửa còn nguyên
  await page.route('**/ton-kho/ke', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Không có quyền' } }) }) : r.continue()));
  await btn(page, 'Lưu cấu hình').click();
  await expect(page.getByRole('alert')).toContainText('Chưa lưu được cấu hình kệ.');
  await expect(state(page)).toContainText('CHƯA LƯU');
  await page.unroute('**/ton-kho/ke');
  // đã lưu ở máy chủ nhưng mất trả lời, rồi tải lại trang; trong lúc đó người khác lưu bản mới hơn: gửi lại không đè lên bản của họ
  await page.route('**/ton-kho/ke', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await btn(page, 'Lưu cấu hình').click();
  await expect(page.getByRole('alert')).toContainText('Bấm Gửi lại');
  await page.unroute('**/ton-kho/ke');
  await (await client(request))('/api/v1/kiot/ton-kho/ke', { chi_nhanh: 'CNS', shelves: [{ name: 'Người khác', skus: ['0KE3'] }] });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Bấm Gửi lại');
  await expect(btn(page, 'Lưu cấu hình')).toHaveCount(0);
  await expect(btn(page, 'Thêm kệ')).toBeDisabled();
  expect((await ma(page))[0]).toBe('Tủ mẫu 0KE4 CHUACO 0KE1');
  await page.getByLabel('Kéo mã 0KE1', { exact: true }).dragTo(page.locator('tr', { hasText: 'Món 0KE4' })); // đang chờ gửi lại thì kéo cũng không đổi
  expect((await ma(page))[0]).toBe('Tủ mẫu 0KE4 CHUACO 0KE1');
  await btn(page, 'Gửi lại').click();
  await expect(page.getByRole('status')).toHaveText('Đã lưu cấu hình kệ.');
  expect(await luu()).toEqual([{ name: 'Người khác', skus: ['0KE3'] }]);
  await expect.poll(async () => (await ma(page))[0]).toBe('Người khác 0KE3');
  await btn(page, 'Lấy mẫu').click();
  await dongY(page, 'Thay');
  await btn(page, 'Lưu cấu hình').click();
  await expect(page.getByRole('status')).toHaveText('Đã lưu cấu hình kệ.');
  expect(await luu()).toEqual([{ name: 'Tủ mẫu', skus: ['0KE4', 'CHUACO', '0KE1'] }]);

  await btn(page, 'Xoá cấu hình').click();
  await expect(hop(page)).toContainText('Danh sách kiểm quay về xếp theo nhóm hàng.');
  await dongY(page, 'Xoá cấu hình');
  await expect(state(page)).toContainText('chưa có cấu hình kệ');
  expect(await luu()).toBeUndefined();
  await toi(page, 'Bán hàng'); // không còn gì chưa lưu thì đi thẳng
  await expect(page).toHaveURL(/#\/ban-hang/);
});
