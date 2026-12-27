// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — dữ liệu và thao tác chung của E2E form đề nghị điều chuyển (quầy DNA, kho KG).
import type { APIRequestContext, Page } from '@playwright/test';
import { query } from './csdl';
import { TODAY } from './kho-mau';
import { client, dialog, open, vaoChiNhanh } from './mau';

export const ngay = (n: number) => { const d = new Date(`${TODAY}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const vn = (n: number) => ngay(n).split('-').reverse().join('/');
export const id: Record<string, string> = {};
export const form = (p: Page) => dialog(p).first(), nut = (p: Page, name: string) => form(p).getByRole('button', { name, exact: true });
export const dong = (p: Page) => form(p).getByRole('table', { name: 'Dòng hàng của phiếu' }).locator('tbody tr');
export const sl = (p: Page, sku: string, n: number) => form(p).getByLabel(`Số lượng ${sku} dòng ${n}`);
export const tim = (p: Page) => form(p).getByPlaceholder('Nhập mã hàng hoặc tên sản phẩm…'), noi = (p: Page) => form(p).getByRole('combobox', { name: 'Gửi tới chi nhánh *' });
export const luu = async (no: string) => (await query(`SELECT d.version::int AS v, d.to_branch, d.status, d.note, d.partner_code AS kh, (SELECT json_agg(json_build_array(l.sku, l.qty_base::float, l.note, l.lot_no, to_char(l.exp_date, 'YYYY-MM-DD')) ORDER BY l.sku, l.qty_base) FROM kiot_de_nghi_chuyen_dong l WHERE l.request_id = d.id) AS dong FROM kiot_de_nghi_chuyen d WHERE d.request_no = $1`, [no]))[0];
export const dem = async () => (await query(`SELECT count(*)::int AS n FROM kiot_de_nghi_chuyen WHERE from_branch = 'CNG'`))[0]!.n;
export async function man(page: Page, email = 'lan@vi-du.test') {
  await open(page, 'DNA', email);
  await page.getByRole('link', { name: 'Phiếu chuyển kho' }).click();
  await vaoChiNhanh(page, 'CNG', page.getByRole('combobox', { name: 'Chi nhánh', exact: true }));
}
export const tao = (p: Page) => p.getByRole('button', { name: 'Tạo đề nghị', exact: true }).click();

export async function seed(request: APIRequestContext) {
  for (const r of await query(`SELECT code, id::text AS id FROM cc_items WHERE tenant_id = 9001 AND code LIKE '0DNA%'`)) id[String(r.code)] = String(r.id);
  if (Object.keys(id).length > 0) return; // tệp kia đã dựng
  const post = await client(request);
  for (const [sku, name] of [['0DNA1', 'Dầu tắm gội'], ['0DNA2', 'Kem hăm'], ['0DNA3', 'Tăm bông'], ['0DNA10', 'Dầu tắm gội túi']] as const) {
    const d = await post('/api/v1/catalog/item', { code: sku, name, uom: 'Chai' }); id[sku] = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/gia', { item_id: id[sku], unit: 'Chai', kho: '', gia: '50000' });
  }
  await post(`/api/v1/catalog/item/${id['0DNA1']}/units`, { item_id: id['0DNA1'], unit: 'Thùng', ratio: 12 });
  await post('/api/v1/kiot/gia', { item_id: id['0DNA1'], unit: 'Thùng', kho: '', gia: '580000' });
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KG', lines: [
    { item_id: id['0DNA1'], counted: '30', lots: [{ lot_no: 'XA', exp_date: ngay(300), qty: '20' }, { lot_no: 'GAN', exp_date: ngay(30), qty: '10' }] },
    { item_id: id['0DNA2'], counted: '4.5' }, { item_id: id['0DNA10'], counted: '2' }] });
}
