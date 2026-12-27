// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — khung dùng chung cho test Lane 4 (quỹ, chuyển kho): API thật trên PostgreSQL thử, khoá theo vai / quyền / phạm vi chi nhánh.
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
if (!/test/.test(new URL(url).pathname)) throw new Error(`Từ chối chạy test trên CSDL không phải test: ${url}`);
process.env.DATABASE_URL = url;
process.env.KIOT_APP_ROLE = 'kiot_app';
process.env.DB_SET_ROLE = 'kiot_app';
process.env.BIZCITY_INSTANCE = 'kiot-test';
process.env.JWT_SECRET ??= 'kiot-test-secret-khong-dung-o-ban-that';

export interface Nguoi { tenant: number; role: 'kiot_quan_ly' | 'kiot_thu_ngan'; them?: string[]; bo?: string[]; branchScope?: string[] }
export type Phuong = 'GET' | 'POST' | 'PUT';

/** SQL bằng chủ CSDL. `lui` = tắt trigger trong phiên này (chỉ để lùi ngày dữ liệu thử). */
export async function pgq(q: string, p: unknown[] = [], lui = false): Promise<Record<string, unknown>[]> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    if (lui) await c.query('SET session_replication_role = replica');
    return (await c.query(q, p)).rows as Record<string, unknown>[];
  } finally { await c.end(); }
}

export const day = (n: number) => new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())) + n * 86_400_000).toISOString().slice(0, 10);

export async function khung(tienTo: string, nguoi: Record<string, Nguoi>) {
  const RUN = Date.now().toString(36).toUpperCase();
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  for (const id of new Set(Object.values(nguoi).map((n) => n.tenant))) {
    await pgq('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `${tienTo}-test-${id}`]);
  }
  const { createKiotServer } = await import('../src/server.js');
  const server = await createKiotServer();
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const khoa = (ten: string) => `${tienTo}_${ten}_000000000000000000`;
  registerApiKeyResolver({ prefix: `${tienTo}_`, async resolve(_r, k) {
    const e = Object.entries(nguoi).find(([ten]) => khoa(ten) === k);
    if (!e) return null;
    const n = e[1], perms = new Set<string>([...rolePermissions(n.role), ...(n.them ?? [])]);
    for (const x of n.bo ?? []) perms.delete(x);
    return { tenantId: String(n.tenant), actor: `user:${e[0]}`, actorName: e[0], kind: 'user', role: n.role, permissions: perms, branchScope: n.branchScope ?? null } as never;
  } });
  let seq = 0;
  const goi = (ten: string, method: Phuong, path: string, body?: object, idem?: string) => server.app.inject({
    method, url: `/api/v1${path}`, ...(body ? { payload: body } : {}),
    headers: { 'x-api-key': khoa(ten), ...(method === 'GET' ? {} : { 'idempotency-key': idem ?? `${tienTo}-${RUN}-${++seq}` }) },
  });
  const ok = async (r: ReturnType<typeof goi>) => {
    const x = await r;
    if (x.statusCode >= 300) throw new Error(`${x.statusCode}: ${x.body}`);
    return x.json().data;
  };
  return {
    RUN, goi, ok, dong: () => server.close(),
    quay: (tenant: number, code: string, kho: string, chiNhanh = '') =>
      pgq(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, $2, 'Quầy', $3, $4, 'test')`, [tenant, code, kho, chiNhanh]),
    /** Mặt hàng 100.000đ / Chai (8%), tồn đầu ở kho; trả item_id. */
    async hang(ten: string, code: string, kho: string, ton: string, donVi: { unit: string; ratio: number }[] = []): Promise<string> {
      const r = await ok(goi(ten, 'POST', '/catalog/item', { code, name: `Hàng ${code}`, uom: 'Chai' }));
      const id = String(r.item_id ?? r.id);
      for (const u of donVi) await ok(goi(ten, 'POST', `/catalog/item/${id}/units`, { item_id: id, ...u }));
      await ok(goi(ten, 'POST', '/kiot/hang-ban', { item_id: id, tax_code: 'R08' }));
      await ok(goi(ten, 'POST', '/kiot/gia', { item_id: id, unit: 'Chai', kho: '', gia: '100000' }));
      if (ton !== '0') await ok(goi(ten, 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: id, counted: ton }] }));
      return id;
    },
    ban: (ten: string, quay: string, item: string, payments: object[], qty = '1') =>
      ok(goi(ten, 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: item, qty }], payments })),
  };
}
