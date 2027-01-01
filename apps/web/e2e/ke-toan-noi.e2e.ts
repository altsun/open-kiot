// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:39 PM Johnny Chu - Chu Hoàng Anh] P4-3 — E2E form nối Open Kế toán: khoá API vừa nhập không quay lại màn, trả lời, địa chỉ trang, bộ nhớ trình duyệt, bảng điều khiển hay CSDL. Đầu Kế toán là GIẢ và cố ý lặp lại khoá trong câu lỗi.
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { signIn } from './mau';
import { muc } from './menu';

const TENANT = 9001, OWNER = 'chu-noi@vi-du.test';
const GOOD = `kt_dung_${randomBytes(12).toString('hex')}`, BAD = `kt_sai_${randomBytes(12).toString('hex')}`;
let ledger: Server, url = '';
const seen: string[] = [];

test.beforeAll(async () => {
  ledger = createServer((q, s) => {
    const key = String(q.headers['x-api-key']);
    seen.push(key);
    s.writeHead(key === GOOD ? 200 : 401, { 'content-type': 'application/json' });
    s.end(JSON.stringify(key === GOOD ? { data: { code: 'gia', name: 'Kế toán giả' } } : { error: { code: 'UNAUTHORIZED', message: `Khoá ${key} không đúng` } }));
  });
  await new Promise<void>((r) => { ledger.listen(0, '127.0.0.1', r); });
  url = `http://127.0.0.1:${(ledger.address() as AddressInfo).port}`;
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ nối Kế toán', password_hash, 'owner', now() FROM users WHERE tenant_id = $2 AND email = 'quan-ly@vi-du.test'`, [OWNER, TENANT]);
});
test.afterAll(async () => {
  await query('DELETE FROM kiot_accounting_delivery WHERE tenant_id = $1', [TENANT]);
  await query('DELETE FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT]);
  ledger.closeAllConnections(); ledger.close();
});

const openForm = async (p: Page, email: string) => {
  await signIn(p, email);
  await expect(muc(p, 'Đơn hàng')).toHaveCount(1);
  await p.goto('/#/kiot.ket-noi-ke-toan/list');
};
/** Mọi bảng của CSDL có dòng nào chứa một trong các khoá. */
async function tablesHolding(keys: string[]): Promise<string[]> {
  const all = await query(`SELECT quote_ident(table_name) AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`);
  // một câu cho mọi bảng: mỗi câu là một kết nối mới, hỏi từng bảng thì máy bận là quá giờ của ca
  const one = all.map(({ t }) => `SELECT '${String(t).replace(/'/g, "''")}' AS t WHERE EXISTS (SELECT 1 FROM ${String(t)} x WHERE to_jsonb(x)::text LIKE ANY ($1))`).join(' UNION ALL ');
  return (await query(one, [keys.map((k) => `%${k}%`)])).map((r) => String(r.t));
}

test('quản lý xem được kết nối nhưng không thấy ô nhập khoá', async ({ page }) => {
  await openForm(page, 'quan-ly@vi-du.test');
  await expect(page.getByText('Chỉ chủ cửa hàng nối hoặc đổi khoá được.')).toBeVisible();
  await expect(page.getByLabel('Khoá API')).toHaveCount(0);
});

test('nhập khoá sai rồi đúng: ô khoá trống ngay khi gửi, khoá không quay lại ở bất cứ đâu; đổi địa chỉ phải nhập lại khoá', async ({ page }) => {
  const back: string[] = [];
  page.on('console', (m) => back.push(m.text()));
  page.on('pageerror', (e) => back.push(String(e)));
  page.on('response', (r) => { void r.text().then((t) => back.push(r.url() + t), () => {}); });
  await openForm(page, OWNER);
  const key = page.getByLabel('Khoá API'), save = page.getByRole('button', { name: 'Kiểm tra và lưu' }), alert = page.getByRole('form').getByRole('alert');
  await expect(key).toHaveAttribute('type', 'password');
  await page.getByLabel('Địa chỉ Open Kế toán').fill(url);
  await page.getByLabel('Mã đơn vị ở Kế toán').fill('gia');
  await save.click();
  await expect(alert).toContainText('Nhập khoá API');
  expect(seen).toHaveLength(0); // thiếu khoá thì không gọi đi đâu

  await page.getByLabel('Mã đơn vị ở Kế toán').fill(GOOD); await save.click();
  await expect(alert).toContainText('Khoá API phải nhập ở ô Khoá API');
  await expect(page.getByLabel('Mã đơn vị ở Kế toán')).toHaveValue('');
  await page.getByLabel('Mã đơn vị ở Kế toán').fill('gia');
  expect(seen).toHaveLength(0);

  await key.fill(BAD); await save.click();
  await expect(alert).toContainText('không đúng');
  await expect(key).toHaveValue('');
  expect(seen).toContain(BAD); // khoá có tới Kế toán, và Kế toán đã lặp lại nó trong câu lỗi
  expect(await query('SELECT 1 FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT])).toHaveLength(0);
  await page.screenshot({ path: 'output/e2e/ke-toan-nhap-khoa-sai.png' });

  await key.fill(GOOD); await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu kết nối' })).toBeVisible();
  await expect(key).toHaveValue('');
  await expect(page.locator('tbody tr').filter({ hasText: 'gia' })).toContainText('Đang gửi');
  await page.screenshot({ path: 'output/e2e/ke-toan-nhap-khoa.png' });

  // Trả lời bị mất: báo chưa rõ, khoá cũng không ở lại
  await page.route('**/ke-toan/ket-noi', (r) => r.abort('connectionreset'), { times: 1 });
  await key.fill(GOOD); await save.click();
  await expect(alert).toContainText('Chưa rõ đã lưu hay chưa');
  await expect(key).toHaveValue('');

  // Để trống khoá: đúng địa chỉ cũ thì được, địa chỉ khác thì phải nhập
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu kết nối' })).toBeVisible();
  await page.getByLabel('Địa chỉ Open Kế toán').fill('https://khac.vi-du.test');
  await save.click();
  await expect(alert).toContainText('Khoá đang lưu chỉ dùng cho địa chỉ cũ');

  const kept = await page.evaluate(() => location.href + document.documentElement.outerHTML + JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]) + [...document.querySelectorAll('input')].map((i) => i.value).join('|'));
  expect(back.length).toBeGreaterThan(0);
  for (const k of [GOOD, BAD]) { expect(kept).not.toContain(k); expect(back.join('\n')).not.toContain(k); }
  expect(await tablesHolding([GOOD, BAD])).toEqual([]);
  expect(await tablesHolding([OWNER])).toContain('users'); // phép soi có tìm được chữ thường trong CSDL
});

// [2026-12-28 08:58 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET — công tắc gửi chênh lệch két, dùng kết nối của ca trước
test('đang nối: chủ cửa hàng tắt rồi bật gửi chênh lệch két, tải lại vẫn giữ; máy chủ từ chối thì báo lỗi và không đổi', async ({ page }) => {
  await openForm(page, OWNER);
  const box = page.getByLabel('Chốt ca lệch két thì gửi phiếu sang Kế toán');
  await expect(box).toBeChecked(); // mặc định bật
  await box.click();
  await expect(box).not.toBeChecked();
  await page.reload();
  await expect(box).not.toBeChecked();
  await page.route('**/ke-toan/lech-ket', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"error":{"code":"FORBIDDEN","message":"Không đủ quyền"}}' }), { times: 1 });
  await box.click();
  await expect(page.getByRole('alert')).toContainText('Chưa đổi được');
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(box).toBeChecked();
  await page.screenshot({ path: 'output/e2e/ke-toan-lech-ket.png' });
});
