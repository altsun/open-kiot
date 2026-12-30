// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — migration 0209 trên dữ liệu CŨ: điền mã khoản thu cho bảng thanh toán chỉ-thêm mà không nới trigger.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { testDbUrl } from '../../../tests/csdl-test.js';

const url = testDbUrl();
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
      for (const [i, u] of U.entries()) await c.query(`INSERT INTO kiot_sale (id, tenant_id, doc_ref, sale_no, quay_id, business_date, payment_status, before_tax, tax, total, paid_total, created_by)
        VALUES ($1, 1, $2, $3, 1, '2026-12-01', 'paid', 100, 8, 108, 108, 't')`, [i + 1, `kiot.sale:${u}`, `HD${i}`]);
      await c.query(`INSERT INTO kiot_sale_payment (id, tenant_id, sale_id, method_code, amount) VALUES (11, 1, 1, 'TM', 8), (12, 1, 2, 'TM', 108), (13, 1, 1, 'QR', 100)`);
      await c.query(readFileSync(new URL('../../../db/migrations/0209_kiot_ma_khoan_thu.sql', import.meta.url), 'utf8'));
      const { rows } = await c.query('SELECT id::int, amount::text, collection_id FROM kiot_sale_payment ORDER BY id');
      expect(rows).toEqual([{ id: 11, amount: '8.00', collection_id: `kiot:${U[0]}:1` }, { id: 12, amount: '108.00', collection_id: `kiot:${U[1]}:1` }, { id: 13, amount: '100.00', collection_id: `kiot:${U[0]}:2` }]);
      await expect(c.query("UPDATE kiot_sale_payment SET collection_id = 'x'")).rejects.toThrow(/chỉ thêm/);
    } finally { await c.query('ROLLBACK'); await c.end(); }
  });

  // [2026-12-27 11:21 AM Johnny Chu - Chu Hoàng Anh] L2-NO — chủ bảng KHÔNG superuser, RLS ép cả chủ bảng, dòng cũ của hai doanh nghiệp: điền đủ, không dòng nào bị RLS giấu
  it.each([[false], [true]])('0209, 0210, 0211 chạy bằng chủ bảng không superuser (phiên gắn doanh nghiệp: %s)', async (ganDoanhNghiep) => {
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('CREATE ROLE chu_0209 NOSUPERUSER NOBYPASSRLS; CREATE SCHEMA cu_rls AUTHORIZATION chu_0209; GRANT USAGE ON SCHEMA public TO chu_0209');
      await c.query('SET LOCAL ROLE chu_0209; SET LOCAL search_path = cu_rls, public');
      // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — như bộ chạy migration của lõi: mở phạm vi hệ thống
      await c.query("SELECT set_config('bizcity.tenant_scope', 'all', true)");
      await c.query(`CREATE TABLE cu_rls.kiot_sale (id bigint, tenant_id bigint NOT NULL, doc_ref text, quay_id bigint, partner_code text, partner_name text, total numeric(18,2), paid_total numeric(18,2));
        CREATE TABLE cu_rls.kiot_sale_line (id bigint); CREATE TABLE cu_rls.kiot_sale_payment (id bigint, tenant_id bigint NOT NULL, sale_id bigint, amount numeric(18,2));
        CREATE TABLE cu_rls.kiot_return (id bigint PRIMARY KEY, tenant_id bigint NOT NULL, doc_ref text, refund_method text CONSTRAINT kiot_return_refund_method_check CHECK (refund_method IN ('TM', 'CK')), total numeric(18,2))`);
      for (const t of ['kiot_sale', 'kiot_sale_payment', 'kiot_return']) await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${t} FORCE ROW LEVEL SECURITY; CREATE POLICY p ON ${t} USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id))`);
      await c.query('CREATE TRIGGER kiot_sale_payment_chi_them BEFORE UPDATE OR DELETE ON kiot_sale_payment FOR EACH ROW EXECUTE FUNCTION kiot_chi_them()');
      await c.query("INSERT INTO kiot_sale VALUES (1, 7, 'kiot.sale:AAA', 1, 'KHACH-LE', 'Khách lẻ', 5, 5), (2, 8, 'kiot.sale:BBB', 1, 'KHACH-LE', 'Khách lẻ', 6, 6)");
      await c.query('INSERT INTO kiot_sale_payment VALUES (1, 7, 1, 5), (2, 8, 2, 6)');
      await c.query("INSERT INTO kiot_return VALUES (1, 7, 'kiot.return:CCC', 'TM', 5), (2, 8, 'kiot.return:DDD', 'CK', 6), (3, 8, 'kiot.return:EEE', 'CK', 0)");
      if (ganDoanhNghiep) await c.query("SELECT set_config('bizcity.tenant_id', '7', true), set_config('bizcity.tenant_scope', '', true)");
      const chay = async (): Promise<void> => { for (const m of ['0209_kiot_ma_khoan_thu', '0210_kiot_ban_no', '0211_kiot_doi_hang']) await c.query(readFileSync(new URL(`../../../db/migrations/${m}.sql`, import.meta.url), 'utf8')); };
      // phiên bị gắn doanh nghiệp (bộ chạy migration của lõi không gắn): phải DỪNG, không được điền thiếu trong im lặng
      if (ganDoanhNghiep) { await expect(chay()).rejects.toThrow(/null values/); return; }
      await chay();
      const { rows } = await c.query('SELECT p.tenant_id::int, collection_id, debt_total::text FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id ORDER BY 1');
      expect(rows).toEqual([{ tenant_id: 7, collection_id: 'kiot:AAA:1', debt_total: '0.00' }, { tenant_id: 8, collection_id: 'kiot:BBB:1', debt_total: '0.00' }]);
      expect((await c.query('SELECT collection_id FROM kiot_return ORDER BY id')).rows.map((r) => r.collection_id)).toEqual(['kiot:CCC:1', 'kiot:DDD:1', null]);
    } finally { await c.query('ROLLBACK'); await c.end(); }
  });
});
