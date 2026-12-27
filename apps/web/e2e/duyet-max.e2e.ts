// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:54 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DMD — E2E duyệt phiếu tồn max trên API + PostgreSQL thật: chốt số, mất trả lời, gắn mã trước và sau khi duyệt, huỷ phiếu đã gửi, thu ngân không thấy.
import { expect, test, type Page } from '@playwright/test';
import { btn, kho } from './kho-mau';
import { client, dialog } from './mau';
import { query } from './csdl';

const id: Record<string, string> = {}, CO = 'Đăng ký max hàng có sẵn', MOI = 'Đăng ký max hàng mới', SEP = 'quan-ly@vi-du.test';
const duyet = (p: Page) => p.getByRole('region', { name: 'Duyệt phiếu' });
const chot = (p: Page, sku: string) => p.getByLabel(`Max chốt ${sku} của CNDM`);
const hoi = (p: Page, nut: string) => p.getByRole('alertdialog').getByRole('button', { name: nut, exact: true }).click();
const bao = (p: Page, co: string) => expect(p.getByRole('status').filter({ hasText: co })).toBeVisible();
const db = async (sku: string) => (await query("SELECT trim_scale(max_qty)::text AS m FROM kiot_dinh_muc WHERE tenant_id = 9001 AND kho = 'KDM' AND item_id = $1", [id[sku]]))[0]?.m ?? null;
async function mo(p: Page, tab: string, tieuDe: string, email?: string) {
  await kho(p, tab, 'DMA', 'CNDM', email);
  await p.getByRole('table', { name: 'Phiếu đăng ký' }).locator('tbody tr').filter({ hasText: tieuDe }).getByRole('button').click();
  await expect(p.getByRole('heading', { name: tieuDe })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => {
  const sep = await client(request);
  for (const [sku, name] of [['DUYET1', 'Bỉm duyệt một'], ['DUYET2', 'Bỉm duyệt hai'], ['DUYET3', 'Bỉm duyệt ba']] as const) {
    const d = await sep('/api/v1/catalog/item', { code: sku, name, uom: 'Gói' });
    id[sku] = String(d.item_id ?? d.id);
  }
  const phieu = (kind: string, title: string, lines: object[]) => sep('/api/v1/kiot/ton-max/phieu', { kind, chi_nhanh: 'CNDM', title, submit: true, lines });
  await phieu('existing', 'Chờ chốt số', [{ line_key: 'a', item_id: id['DUYET1'], max: '20' }, { line_key: 'b', item_id: id['DUYET2'], max: '8' }]);
  await phieu('existing', 'Chờ bị huỷ', [{ line_key: 'a', item_id: id['DUYET3'], max: '5' }]);
  await phieu('new_item', 'Hàng mới chờ mã', [{ line_key: 'a', name: 'Tã mới A', max: '12' }, { line_key: 'b', name: 'Tã mới B', max: '7' }]);
});

test('thu ngân chỉ xem; quản lý chốt số, ô sai thì chưa duyệt được; mất trả lời thì gửi lại đúng số đã chốt, chỉ duyệt một lần', async ({ page, browser }) => {
  const may = await browser.newContext(), lan = await may.newPage();
  await mo(lan, CO, 'Chờ chốt số');
  await expect(lan.getByText('Chờ người quản lý toàn cửa hàng duyệt.')).toBeVisible();
  await expect(lan.getByRole('table', { name: 'Dòng hàng của phiếu' })).toBeVisible();
  await expect(duyet(lan)).toHaveCount(0);
  await may.close();

  await mo(page, CO, 'Chờ chốt số', SEP);
  await expect(chot(page, 'DUYET1')).toHaveValue('20');
  await chot(page, 'DUYET1').fill('');
  await btn(page, 'Duyệt').click();
  await expect(page.getByRole('alert')).toHaveText('DUYET1: max chốt trống hoặc không hợp lệ.');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await chot(page, 'DUYET1').fill('15');
  await page.getByLabel('Ghi chú duyệt').fill('kho nhỏ');
  let n = 0;
  await page.route('**/api/v1/kiot/ton-max/duyet', async (r) => { if (n++ > 0) return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await btn(page, 'Duyệt').click();
  await expect(page.getByRole('alertdialog')).toContainText('Tồn max của các chi nhánh đổi ngay theo số chốt.');
  await hoi(page, 'Duyệt');
  await expect(page.getByRole('alert')).toContainText('Bấm Gửi lại');
  await expect(chot(page, 'DUYET1')).toBeDisabled();
  await expect(chot(page, 'DUYET1')).toHaveValue('15');
  await btn(page, 'Gửi lại').click();
  await bao(page, 'Đã duyệt phiếu, tồn max đã đổi.');
  await expect(duyet(page)).toHaveCount(0);
  await expect(page.getByText('Ghi chú duyệt: kho nhỏ')).toBeVisible();
  expect([await db('DUYET1'), await db('DUYET2')]).toEqual(['15', '8']);
  expect(await query("SELECT version, status FROM kiot_dinh_muc_phieu WHERE tenant_id = 9001 AND title = 'Chờ chốt số'")).toEqual([{ version: 2, status: 'approved' }]);
});

test('hàng mới: gắn mã trước khi duyệt thì giữ số đang chốt; duyệt khi còn dòng chưa mã; gắn mã sau duyệt thì ghi ngay', async ({ page }) => {
  const gan = async (ten: string, ma: string) => {
    await page.getByRole('button', { name: `Gắn mã cho ${ten}` }).click();
    await dialog(page).getByRole('combobox').fill(ma);
    await dialog(page).getByRole('option').filter({ hasText: ma }).click();
    await bao(page, 'Đã gắn mã hàng.');
  };
  await mo(page, MOI, 'Hàng mới chờ mã', SEP);
  await chot(page, 'Tã mới A').fill('10');
  await gan('Tã mới A', 'DUYET2');
  await expect(chot(page, 'DUYET2')).toHaveValue('10');
  expect(await db('DUYET2')).toBe('8');
  await btn(page, 'Duyệt').click();
  await expect(page.getByRole('alertdialog')).toContainText('Còn 1 dòng chưa gắn mã');
  await hoi(page, 'Duyệt');
  await bao(page, 'Đã duyệt phiếu, tồn max đã đổi.');
  expect(await db('DUYET2')).toBe('10');
  await expect(page.getByRole('heading', { name: 'Dòng chờ gắn mã' })).toBeVisible();
  await expect(btn(page, 'Duyệt')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gắn mã cho Tã mới A' })).toHaveCount(0);
  await gan('Tã mới B', 'DUYET3');
  expect(await db('DUYET3')).toBe('7');
  await expect(page.getByRole('heading', { name: 'Dòng chờ gắn mã' })).toHaveCount(0);
});

test('quản lý huỷ phiếu đã gửi kèm ghi chú, tồn max không đổi', async ({ page }) => {
  await mo(page, CO, 'Chờ bị huỷ', SEP);
  await page.getByLabel('Ghi chú duyệt').fill('chưa cần');
  await btn(page, 'Huỷ phiếu').click();
  await hoi(page, 'Huỷ phiếu');
  await bao(page, 'Đã huỷ phiếu đăng ký max.');
  await expect(page.getByRole('heading', { name: 'Chờ bị huỷ · Đã huỷ' })).toBeVisible();
  await expect(page.getByText('Ghi chú duyệt: chưa cần')).toBeVisible();
  expect(await db('DUYET3')).toBe('7');
});
