// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CSDL riêng cho E2E: cùng máy chủ với TEST_DATABASE_URL, tên kiot_test_e2e; từ chối mọi tên không có "test".
import { createRequire } from 'node:module';
import path from 'node:path';

const pg = createRequire(path.resolve('apps/api/package.json'))('pg') as { Client: new (o: { connectionString: string }) => { connect(): Promise<void>; end(): Promise<void>; query(t: string, v?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> } };
const base = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
export const E2E_URL = base.replace(/\/[^/?]+(\?|$)/, '/kiot_test_e2e$1');
for (const u of [base, E2E_URL]) if (!/test/.test(new URL(u).pathname)) throw new Error(`Từ chối chạy E2E trên CSDL không phải test: ${new URL(u).pathname}`);

export async function query(text: string, v: unknown[] = [], url = E2E_URL): Promise<Record<string, unknown>[]> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return (await c.query(text, v)).rows; } finally { await c.end(); }
}
/** Tạo lại CSDL E2E từ đầu. */
export async function recreate(): Promise<void> {
  await query('DROP DATABASE IF EXISTS kiot_test_e2e WITH (FORCE)', [], base);
  await query('CREATE DATABASE kiot_test_e2e', [], base);
}
/** Số đơn và số khoá thanh toán của một quầy — đếm ở CSDL, không nhìn màn. */
export const salesOf = (quay: string) => query(`SELECT s.sale_no, s.total::text, s.created_by FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY s.id`, [quay]);
export const paymentsOf = (quay: string) => query(`SELECT p.method_code AS method, p.amount::text, p.tendered::text FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id AND s.tenant_id = p.tenant_id
  JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY p.id`, [quay]);
