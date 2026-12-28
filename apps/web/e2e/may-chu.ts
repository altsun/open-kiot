// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] P3-2 — máy chủ E2E: dựng lại CSDL kiot_test_e2e, migrate, gieo cửa hàng mẫu (dữ liệu giả) qua API thật, rồi mở cổng.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { E2E_URL, query, recreate } from './csdl';

Object.assign(process.env, { DATABASE_URL: E2E_URL, KIOT_APP_ROLE: 'kiot_app', DB_SET_ROLE: 'kiot_app', BIZCITY_INSTANCE: 'kiot-e2e', DATA_DIR: path.resolve('output/e2e-data'), JWT_SECRET: 'kiot-e2e-secret-khong-dung-o-ban-that', BIZCITY_SECRETS_KEY: randomBytes(32).toString('hex') });
export const TENANT = 9001;

async function main() {
  await recreate();
  const { migrateInstance } = await import('../../api/src/migrate');
  await migrateInstance(() => {});
  const { createKiotServer } = await import('../../api/src/server');
  const { hashPassword } = await import(pathToFileURL(path.resolve('apps/api/node_modules/@bizcity/platform/dist/core/security/password.js')).href) as { hashPassword: (p: string) => Promise<string> };
  const { MAT_KHAU, QUAY, HANG, HANG_RIENG, KHACH, NGAN_HANG_GIA } = await import('./mau');
  // ngân hàng giả lập đọc giao dịch từ một tệp, không gọi máy thật
  const { registerBankGateway } = await import('../../api/src/qr/cong');
  registerBankGateway({ name: 'Ngân hàng thử', detailUrl: (id) => `https://vi-du.test/gd/${id}`, list: async (q) => {
    const all = existsSync(NGAN_HANG_GIA) ? JSON.parse(readFileSync(NGAN_HANG_GIA, 'utf8')) as never[] : [];
    return { total: all.length, rows: all.slice(q.page * q.size, (q.page + 1) * q.size) };
  } });
  const server = await createKiotServer();
  await query('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $3)', [TENANT, 'e2e', 'Cửa hàng E2E']);
  const h = await hashPassword(MAT_KHAU);
  for (const [email, name, role] of [['lan@vi-du.test', 'Lan', 'kiot_thu_ngan'], ['minh@vi-du.test', 'Minh', 'kiot_thu_ngan'], ['quan-ly@vi-du.test', 'Quản lý', 'kiot_quan_ly'], ['doi-mk@vi-du.test', 'Hà', 'kiot_thu_ngan']]) {
    await query('INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) VALUES ($1, $2, $3, $4, $5, now())', [TENANT, email, name, h, role]);
  }
  for (const code of QUAY) await query(`INSERT INTO kiot_quay (tenant_id, code, name, kho, created_by) VALUES ($1, $2, $3, 'KE2E', 'e2e')`, [TENANT, code, `Quầy ${code}`]);
  // hai quầy của chi nhánh riêng để xem sổ quỹ không lẫn tiền của các ca khác
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNQ' WHERE tenant_id = $1 AND code IN ('QUYA', 'QUYB')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNC' WHERE tenant_id = $1 AND code = 'CTA'`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'CKA' THEN 'CNX' ELSE 'CNY' END, kho = CASE code WHEN 'CKA' THEN 'KX' ELSE 'KY' END WHERE tenant_id = $1 AND code IN ('CKA', 'CKB')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNZ', kho = 'KZ' WHERE tenant_id = $1 AND code = 'XDCA'`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'KEA' THEN 'CNS' ELSE 'CNT' END, kho = CASE code WHEN 'KEA' THEN 'KS' ELSE 'KT' END WHERE tenant_id = $1 AND code IN ('KEA', 'KEB')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNH', kho = 'KH' WHERE tenant_id = $1 AND code = 'HANA'`, [TENANT]);
  // hai chi nhánh riêng cho ca nhận tiền và lập liền hai phiếu chuyển
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'CTC' THEN 'CNE' ELSE 'CNF' END WHERE tenant_id = $1 AND code IN ('CTC', 'CTD')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNG', kho = 'KG' WHERE tenant_id = $1 AND code = 'DNA'`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'NKA' THEN 'CNL' ELSE 'CNM' END, kho = CASE code WHEN 'NKA' THEN 'KL' ELSE 'KM' END WHERE tenant_id = $1 AND code IN ('NKA', 'NKB')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNDM', kho = 'KDM' WHERE tenant_id = $1 AND code = 'DMA'`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CN' || code, kho = 'K' || code WHERE tenant_id = $1 AND code IN ('TONA', 'TONB', 'TONC')`, [TENANT]);
  // [2026-12-28 06:10 PM Johnny Chu - Chu Hoàng Anh] L3-DOI-DUYET — một chi nhánh hai quầy cho ca chuyển tiền trong ca; hai chi nhánh cho ca đổi hàng khác cửa hàng
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'DOIDA' THEN 'CNDA' WHEN 'DOIDB' THEN 'CNDB' ELSE 'CNTK' END WHERE tenant_id = $1 AND code IN ('CTKA', 'CTKB', 'DOIDA', 'DOIDB')`, [TENANT]);
  // chi nhánh đã khai tài khoản QR; chi nhánh mặc định của các quầy khác thì chưa
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'QRKHOA' THEN 'CNQRKHOA' ELSE 'CNCOQR' END WHERE tenant_id = $1 AND code IN ('QR', 'QRCHIA', 'QRHUY', 'QRNGOAI', 'QRKHOA', 'DOICAO', 'DOICK', 'QRGIO', 'SHIPTHU')`, [TENANT]);
  for (const cn of ['CNCOQR', 'CNQRKHOA']) await query(`INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, bank_bin, account_number, account_holder, submitted_by, status, reviewed_by, reviewed_at)
    VALUES ($1, $2, 'A', 'B', '0900000001', '970415', '1020304050', 'CUA HANG THU', 'e2e', 'approved', 'e2e', now())`, [TENANT, cn]);
  // hai quầy hai kho của một chi nhánh riêng để xem các màn Kho
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNK', kho = CASE code WHEN 'KHOA' THEN 'KKA' ELSE 'KKB' END WHERE tenant_id = $1 AND code IN ('KHOA', 'KHOB')`, [TENANT]);
  // hai chi nhánh riêng cho các ca mất trả lời (quỹ, chuyển tiền, chuyển kho)
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'MATQUY' THEN 'CNM' ELSE 'CNN' END, kho = CASE code WHEN 'MATQUY' THEN 'KM' ELSE 'KN' END WHERE tenant_id = $1 AND code IN ('MATQUY', 'MATNHAN')`, [TENANT]);
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'TRAQA' THEN 'CNTA' ELSE 'CNTB' END WHERE tenant_id = $1 AND code IN ('TRAQA', 'TRAQB')`, [TENANT]); // L3-TRA-QL
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CNBC', kho = 'KBC' WHERE tenant_id = $1 AND code = 'BCA'`, [TENANT]);
  const login = await server.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'quan-ly@vi-du.test', password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } });
  const token = login.json().data.accessToken as string;
  let n = 0;
  const post = async (url: string, payload: object) => {
    const r = await server.app.inject({ method: 'POST', url, payload, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `e2e-gieo-${++n}` } });
    if (r.statusCode >= 300) throw new Error(`Gieo dữ liệu hỏng ${url}: ${r.statusCode} ${r.body}`);
    return r.json().data as Record<string, unknown>;
  };
  for (const x of [...Object.values(HANG), ...Object.values(HANG_RIENG)]) {
    const d = await post('/api/v1/catalog/item', { code: x.sku, name: x.name, uom: x.unit });
    const id = String(d.item_id ?? d.id);
    if (x.barcode) await post(`/api/v1/catalog/item/${id}/codes`, { kind: 'barcode', code: x.barcode });
    if (x.tax) await post('/api/v1/kiot/hang-ban', { item_id: id, tax_code: x.tax });
    if (x.price) await post('/api/v1/kiot/gia', { item_id: id, unit: x.unit, kho: '', gia: x.price });
    if ('loc' in x) {
      await post(`/api/v1/catalog/item/${id}/units`, { item_id: id, unit: x.loc.unit, ratio: x.loc.ratio });
      await post('/api/v1/kiot/gia', { item_id: id, unit: x.loc.unit, kho: '', gia: x.loc.price });
    }
    await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KE2E', lines: [{ item_id: id, counted: x.stock }] });
  }
  await post('/api/v1/catalog/partner', { ...KHACH, kind: 'customer' });
  // Vai cửa hàng không có quyền đổi cài đặt; bật bán ghi nợ thẳng ở nơi lõi lưu
  await query(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', coalesce(settings->'kiot', '{}') || '{"sell_on_credit":"on"}') WHERE id = $1`, [TENANT]);
  for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => { void server.close().then(() => process.exit(0), () => process.exit(1)); });
  await server.start({ port: Number(process.env.PORT ?? 8161), host: '127.0.0.1' });
}
main().catch((e: unknown) => { console.error(e); process.exit(1); });
