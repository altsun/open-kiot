// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — migration 0209 trên dữ liệu CŨ: điền mã khoản thu cho bảng thanh toán chỉ-thêm mà không nới trigger.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
if (!/test/.test(new URL(url).pathname)) throw new Error(`Từ chối chạy test trên CSDL không phải test: ${url}`);
Object.assign(process.env, { DATABASE_URL: url, KIOT_APP_ROLE: 'kiot_app', BIZCITY_INSTANCE: 'kiot-test' });
process.env.JWT_SECRET ??= 'kiot-test-secret-khong-dung-o-ban-that';

beforeAll(async () => { await (await import('../src/migrate.js')).migrateInstance(() => {}); });

describe('mã khoản thu (collection_id)', () => {
  it('0209 trên dữ liệu cũ: điền cùng công thức, không đổi cột khác, trigger chỉ thêm còn hiệu lực', async () => {
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await c.query('BEGIN'); // bản sao hai bảng ở lược đồ tạm, không đụng bảng thật mà test khác đang dùng
      await c.query('CREATE SCHEMA cu_0209');
      for (const t of ['kiot_sale', 'kiot_sale_payment']) await c.query(`CREATE TABLE cu_0209.${t} (LIKE public.${t} INCLUDING ALL)`);
      await c.query('SET LOCAL search_path = cu_0209, public');
      await c.query('ALTER TABLE kiot_sale_payment DROP COLUMN collection_id');
      await c.query('CREATE TRIGGER kiot_sale_payment_chi_them BEFORE UPDATE OR DELETE ON kiot_sale_payment FOR EACH ROW EXECUTE FUNCTION kiot_chi_them()');
      const U = ['01ARZ3NDEKTSV4RRFFQ69G5FAV', '01ARZ3NDEKTSV4RRFFQ69G5FAW'];
      for (const [i, u] of U.entries()) await c.query(`INSERT INTO kiot_sale (id, tenant_id, doc_ref, sale_no, quay_id, business_date, payment_status, before_tax, tax, total, created_by)
        VALUES ($1, 1, $2, $3, 1, '2026-12-01', 'paid', 100, 8, 108, 't')`, [i + 1, `kiot.sale:${u}`, `HD${i}`]);
      await c.query(`INSERT INTO kiot_sale_payment (id, tenant_id, sale_id, method_code, amount) VALUES (11, 1, 1, 'TM', 8), (12, 1, 2, 'TM', 108), (13, 1, 1, 'QR', 100)`);
      await c.query(readFileSync(new URL('../../../db/migrations/0209_kiot_ma_khoan_thu.sql', import.meta.url), 'utf8'));
      const { rows } = await c.query('SELECT id::int, amount::text, collection_id FROM kiot_sale_payment ORDER BY id');
      expect(rows).toEqual([{ id: 11, amount: '8.00', collection_id: `kiot:${U[0]}:1` }, { id: 12, amount: '108.00', collection_id: `kiot:${U[1]}:1` }, { id: 13, amount: '100.00', collection_id: `kiot:${U[0]}:2` }]);
      await expect(c.query("UPDATE kiot_sale_payment SET collection_id = 'x'")).rejects.toThrow(/chỉ thêm/);
    } finally { await c.query('ROLLBACK'); await c.end(); }
  });
});
