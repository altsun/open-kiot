// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — hồ sơ khách dùng ở quầy: danh mục đối tác của lõi cộng phần quầy khai / sửa (kiot_khach). Theo open-pos includes/class-tgs-pos-customer-gateway.php (create, update).
import { sql, type RawBuilder } from 'kysely';
import { WALK_IN, type Buyer } from '@open-kiot/retail-kernel';
import type { Tx } from './nap.js';

export const FIELDS = ['name', 'address', 'tax_code', 'email'] as const;
export type Profile = Partial<Record<(typeof FIELDS)[number], string>> & { birthday?: string };

/** Giá trị quầy sửa chỉ thắng khi danh mục vẫn như lúc sửa; danh mục đổi sau đó thì danh mục thắng. */
const pick = (f: (typeof FIELDS)[number]): RawBuilder<string> =>
  sql`CASE WHEN k.${sql.ref(f)} <> '' AND coalesce(k.base->>${sql.lit(f)}, '') = p.${sql.ref(f)} THEN k.${sql.ref(f)} ELSE p.${sql.ref(f)} END AS ${sql.ref(f)}`;

/** Khách đang dùng: code, name, phone, address, tax_code, email, birthday, in_catalog. Mã có trong danh mục (kể cả đã lưu trữ) thì danh mục quyết định còn dùng hay không. */
export const profiles = (tenantId: string) => sql`
  SELECT p.code, ${pick('name')}, p.phone, ${pick('address')}, ${pick('tax_code')}, ${pick('email')}, to_char(k.birthday, 'YYYY-MM-DD') AS birthday, true AS in_catalog
    FROM cc_partners p LEFT JOIN kiot_khach k ON k.tenant_id = p.tenant_id AND k.code = p.code
   WHERE p.tenant_id = ${tenantId}::bigint AND p.kind IN ('customer', 'both') AND p.archived_at IS NULL AND p.code <> ${WALK_IN}
  UNION ALL
  SELECT k.code, k.name, k.phone, k.address, k.tax_code, k.email, to_char(k.birthday, 'YYYY-MM-DD'), false
    FROM kiot_khach k WHERE k.tenant_id = ${tenantId}::bigint AND NOT EXISTS (SELECT 1 FROM cc_partners p WHERE p.tenant_id = k.tenant_id AND p.code = k.code)`;

export async function buyerByCode(tx: Tx, tenantId: string, code: string): Promise<(Buyer & { birthday: string | null }) | null> {
  return (await sql<Buyer & { birthday: string | null }>`SELECT code, name, phone, birthday FROM (${profiles(tenantId)}) c WHERE code = ${code}`.execute(tx)).rows[0] ?? null;
}

/** Khách mới của quầy. Hai quầy cùng thêm một SĐT: một nơi ghi, nơi kia nhận false. */
export async function addCustomer(tx: Tx, tenantId: string, c: { code: string; name: string; phone: string } & Profile, by: { id: string; name: string }): Promise<boolean> {
  const r = await sql<{ code: string }>`INSERT INTO kiot_khach (tenant_id, code, name, phone, address, tax_code, email, birthday, created_by, updated_by, updated_by_name)
    VALUES (${tenantId}::bigint, ${c.code}, ${c.name}, ${c.phone}, ${c.address ?? ''}, ${c.tax_code ?? ''}, ${c.email ?? ''}, ${c.birthday ?? null}::date, ${by.id}, ${by.id}, ${by.name.slice(0, 200)})
    ON CONFLICT (tenant_id, code) DO NOTHING RETURNING code`.execute(tx);
  return r.rows.length === 1;
}

/** Sửa khách: trường trống giữ giá trị đang có; trường được sửa nhớ kèm giá trị danh mục lúc đó. SĐT không đổi. */
export async function editCustomer(tx: Tx, tenantId: string, c: { code: string; name: string; phone: string }, change: Profile, by: { id: string; name: string }): Promise<void> {
  const p = (await sql<Record<(typeof FIELDS)[number], string>>`SELECT name, address, tax_code, email FROM cc_partners WHERE tenant_id = ${tenantId}::bigint AND code = ${c.code}`.execute(tx)).rows[0];
  await addCustomer(tx, tenantId, p ? { code: c.code, name: '', phone: '' } : c, by);
  const set = FIELDS.filter((f) => change[f]), base = p ? Object.fromEntries(set.map((f) => [f, p[f]])) : {};
  await sql`UPDATE kiot_khach SET ${sql.join([...set.map((f) => sql`${sql.ref(f)} = ${change[f]}`), sql`birthday = coalesce(${change.birthday ?? null}::date, birthday)`, sql`base = base || ${JSON.stringify(base)}::jsonb`,
    sql`updated_by = ${by.id}`, sql`updated_by_name = ${by.name.slice(0, 200)}`, sql`updated_at = now()`])} WHERE tenant_id = ${tenantId}::bigint AND code = ${c.code}`.execute(tx);
}
