// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:43 AM Johnny Chu - Chu Hoàng Anh] P4-2 — dựng cửa hàng test có quầy, hàng, giá, tồn; bán / trả qua HTTP thật trên PostgreSQL. Dùng chung cho các tệp test giao chứng từ.
import pg from 'pg';
import { expect } from 'vitest';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
if (!/test/.test(new URL(url).pathname)) throw new Error(`Từ chối chạy test trên CSDL không phải test: ${url}`);
Object.assign(process.env, { DATABASE_URL: url, KIOT_APP_ROLE: 'kiot_app', DB_SET_ROLE: 'kiot_app', BIZCITY_INSTANCE: 'kiot-test' });
process.env.JWT_SECRET ??= 'kiot-test-secret-khong-dung-o-ban-that';

/** Dùng lại kết nối: mở / đóng pg.Client hàng trăm lần làm worker của Node 24 trên Windows hay chết hơn (L-189). */
const pool = new pg.Pool({ connectionString: url, max: 3, allowExitOnIdle: true });
/** Truy vấn bằng vai chủ CSDL (bỏ qua RLS) — chỉ để soi và chỉnh giờ trong test. */
export async function q<T = Record<string, unknown>>(text: string, p: unknown[] = []): Promise<T[]> {
  return (await pool.query(text, p)).rows as T[];
}

export interface Shop { tenant: string; quay: string; key: string; cashier: string; item: string; sell(qty?: string, extra?: object): Promise<{ status: number; ref: string; no: string }>; giveBack(saleNo: string, qty: string): Promise<string>; exchange(saleNo: string, back: string, take: string): Promise<{ ret: string; sale: string }>;
  /** Đơn chờ tiền: `cash` tiền mặt, phần còn lại chờ chuyển khoản QR. */
  sellQr(cash?: string): Promise<{ ref: string; no: string; waiting: string }>; qrPaid(ref: string, amount: string, by?: 'bank' | 'manual', extra?: object): Promise<void>; voidSale(ref: string, reason?: string): Promise<void> }

export async function openShops(prefix: string, ids: readonly number[], branch = '00000') {
  const { migrateInstance } = await import('../../src/migrate.js');
  await migrateInstance(() => {});
  const RUN = Date.now().toString(36).toUpperCase();
  const { createKiotServer } = await import('../../src/server.js');
  const server = await createKiotServer();
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const keyOf = (id: number) => `${prefix}_ql_${id}_0000000000`;
  const cashier = (id: number) => `${prefix}_tn_${id}_0000000000`;
  const perms = new Set([...rolePermissions('kiot_quan_ly'), 'kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui', 'kiot:qr-bao-co']);
  registerApiKeyResolver({ prefix: `${prefix}_`, async resolve(_r, k) {
    const id = ids.find((x) => keyOf(x) === k), tn = ids.find((x) => cashier(x) === k);
    if (tn) return { tenantId: String(tn), actor: `user:${k}`, actorName: 'thu ngân', kind: 'user', role: 'kiot_thu_ngan', permissions: rolePermissions('kiot_thu_ngan') } as never;
    return id ? ({ tenantId: String(id), actor: `user:${k}`, actorName: 'quản lý', kind: 'user', role: 'kiot_quan_ly', permissions: perms } as never) : null;
  } });
  let seq = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown) => server.app.inject({ method, url: path,
    headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': `${prefix}-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
  const shops: Shop[] = [];
  for (const id of ids) {
    const key = keyOf(id), quay = `G${RUN}`.slice(0, 20), kho = `H${RUN}`.slice(0, 20);
    await q('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `${prefix}-${id}`]);
    await q(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, $2, 'Quầy', $3, $4, 'test')`, [id, quay, kho, branch]);
    const r = await req('POST', '/api/v1/catalog/item', key, { code: `NUOC${RUN}`, name: 'Nước suối', uom: 'Chai' });
    const item = String(r.json().data.item_id ?? r.json().data.id);
    expect((await req('POST', '/api/v1/kiot/hang-ban', key, { item_id: item, tax_code: 'R08' })).statusCode).toBe(200);
    expect((await req('POST', '/api/v1/kiot/gia', key, { item_id: item, unit: 'Chai', kho: '', gia: '108000' })).statusCode).toBe(200);
    expect((await req('POST', '/api/v1/kiot/ton-kho/kiem-ke', key, { kho, lines: [{ item_id: item, counted: '5000' }] })).statusCode).toBe(201);
    shops.push({ tenant: String(id), quay, key, cashier: cashier(id), item,
      async sell(qty = '1', extra) {
        const s = await req('POST', '/api/v1/kiot/ban-hang', key, { quay, lines: [{ line_key: '1', item_id: item, qty }], payments: [{ method: 'TM', amount: String(108000 * Number(qty)) }], ...extra });
        const d = s.json().data ?? {};
        const ref = d.sale_no ? (await q<{ doc_ref: string }>('SELECT doc_ref FROM kiot_sale WHERE tenant_id = $1 AND sale_no = $2', [id, d.sale_no]))[0]!.doc_ref : '';
        return { status: s.statusCode, ref, no: String(d.sale_no ?? '') };
      },
      async giveBack(saleNo, qty) {
        const s = await req('POST', '/api/v1/kiot/tra-hang', key, { quay, refund_method: 'TM', reason: 'Khách đổi ý', sale_no: saleNo, lines: [{ line_key: '1', qty }] });
        expect(s.statusCode, s.body).toBe(201);
        return (await q<{ doc_ref: string }>('SELECT doc_ref FROM kiot_return WHERE tenant_id = $1 AND return_no = $2', [id, s.json().data.return_no]))[0]!.doc_ref;
      },
      async exchange(saleNo, back, take) {
        const s = await req('POST', '/api/v1/kiot/doi-hang', key, { quay, return: { sale_no: saleNo, reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: back }] },
          order: { lines: [{ line_key: '1', item_id: item, qty: take }], payments: [{ method: 'TM', amount: String(108000 * (Number(take) - Number(back))) }] } });
        expect(s.statusCode, s.body).toBe(201);
        return { ret: s.json().data.return.return_id, sale: s.json().data.sale.sale_id };
      },
      async sellQr(cash = '0') {
        const waiting = String(108000 - Number(cash));
        const s = await req('POST', '/api/v1/kiot/ban-hang', key, { quay, qr_wait: true, lines: [{ line_key: '1', item_id: item, qty: '1' }],
          payments: [...(Number(cash) ? [{ method: 'TM', amount: cash }] : []), { method: 'QR', amount: waiting }] });
        expect(s.statusCode, s.body).toBe(201);
        return { ref: s.json().data.sale_id, no: s.json().data.sale_no, waiting };
      },
      async qrPaid(ref, amount, by = 'manual', extra) {
        const s = await req('POST', `/api/v1/kiot/ban-hang/${ref}/qr/${by === 'bank' ? 'bao-co' : 'xac-nhan'}`, key, { amount, ...extra });
        expect(s.statusCode, s.body).toBeLessThan(300);
      },
      async voidSale(ref, reason) {
        const s = await req('POST', `/api/v1/kiot/ban-hang/${ref}/huy`, key, reason ? { reason } : {});
        expect(s.statusCode, s.body).toBeLessThan(300);
      } });
  }
  return { server, req, shops };
}

/** Đưa mọi việc của cửa hàng về "đến hạn ngay", đóng mạch — thay cho chờ 2–15 phút. */
export async function skipWait(tenant: string, opts: { breaker?: boolean } = {}): Promise<void> {
  await q('UPDATE kiot_accounting_delivery SET next_at = now() - interval \'1 second\' WHERE tenant_id = $1', [tenant]);
  if (opts.breaker !== false) await q('UPDATE kiot_accounting_shop SET open_until = NULL WHERE tenant_id = $1', [tenant]);
}

export interface Delivery { id: string; doc_ref: string; doc_type: string; version: number; ledger: string; status: string; next_step: string; code: string; message: string; sent_count: number; attempts: number; payload: Record<string, unknown> | null; next_at: Date }
export const deliveries = (tenant: string): Promise<Delivery[]> => q<Delivery>('SELECT * FROM kiot_accounting_delivery WHERE tenant_id = $1 ORDER BY id', [tenant]);
export const deliveryOf = async (tenant: string, ref: string): Promise<Delivery | undefined> => (await deliveries(tenant)).find((d) => d.doc_ref === ref);

/** Giao sự kiện outbox của cửa hàng cho bộ xếp hàng. */
export async function pump(tenant: string): Promise<void> {
  const { dispatchOnce } = await import('@bizcity/platform/core/events');
  for (let i = 0; i < 20; i++) if ((await dispatchOnce({ consumers: ['kiot.accounting-queue'], tenantId: tenant, limit: 200 })).done === 0) return;
}

export async function connect(tenant: string, baseUrl: string, apiKey: string, remoteTenant = 'gia'): Promise<void> {
  const { db } = await import('@bizcity/platform/db/client');
  const { withRequestContext } = await import('@bizcity/platform/core/request-context');
  const { saveConnection } = await import('../../src/ke-toan/ket-noi.js');
  await withRequestContext({ requestId: 'test', correlationId: 'test', tenantId: tenant }, () => db.transaction().execute((tx) => saveConnection(tx as never, tenant, { baseUrl, remoteTenant, apiKey }, 'test')));
}
