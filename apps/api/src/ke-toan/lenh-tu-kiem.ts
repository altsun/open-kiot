// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:36 PM Johnny Chu - Chu Hoàng Anh] P4-4 — `pnpm kiot:selfcheck`: tự kiểm kết nối Open Kế toán của mọi cửa hàng đã nối (hoặc một mã cửa hàng). Có mục hỏng ⇒ thoát mã 1. Chỉ đọc, không gửi chứng từ.
import { sql } from 'kysely';
import { closeDatabase } from '@bizcity/server';
import { db } from '@bizcity/platform/db/client';
import { withRequestContext } from '@bizcity/platform/core/request-context';
import type { Tx } from '../ban-hang/nap.js';
import { acrossShops, CONNECTION_CHECK } from '../moi-cua-hang.js';
import { KetoanApiAdapter } from './http.js';
import { readApiKey, shopConnection } from './ket-noi.js';
import { selfCheck, type CheckLine } from './tu-kiem.js';

export interface ShopReport { shop: string; ok: boolean; checks: CheckLine[] }
const fail = (code: string, message: string): CheckLine[] => [{ code, level: 'fail', message }];

async function checkShop(tenantId: string): Promise<CheckLine[]> {
  try {
    return await withRequestContext({ requestId: `kiot-selfcheck-${tenantId}`, correlationId: `kiot-selfcheck-${tenantId}`, tenantId }, () => db.transaction().execute(async (trx) => {
      const tx = trx as unknown as Tx, shop = await shopConnection(tx, tenantId), apiKey = shop && await readApiKey(tx, tenantId);
      if (!shop || !apiKey) return fail('CONNECTION', 'Chưa có khoá API của Open Kế toán');
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
      return selfCheck(tx, tenantId, shop, new KetoanApiAdapter({ baseUrl: shop.base_url, apiKey, timeoutMs: 10_000 }), today);
    }));
  } catch (e) {
    if ((e as { code?: string }).code !== 'NOT_READY') throw e;
    return fail('SECRETS_KEY', 'Không mở được kho bí mật: kiểm BIZCITY_SECRETS_KEY');
  }
}

/** Kiểm từng cửa hàng đã nối; `code` = chỉ một cửa hàng. Cửa hàng chưa nối không có trong kết quả. */
export async function checkConnections(code?: string): Promise<ShopReport[]> {
  // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — đọc danh sách cửa hàng của mọi doanh nghiệp
  const shops = await acrossShops(CONNECTION_CHECK, async (trx) => (await sql<{ id: string; code: string }>`SELECT t.id::text, t.code FROM kiot_accounting_shop s JOIN tenants t ON t.id = s.tenant_id
    WHERE ${code ?? null}::text IS NULL OR t.code = ${code ?? null}::text ORDER BY t.id`.execute(trx)).rows);
  const out: ShopReport[] = [];
  for (const s of shops) { const checks = await checkShop(s.id); out.push({ shop: s.code, ok: checks.every((c) => c.level !== 'fail'), checks }); }
  return out;
}

const MARK = { ok: 'ĐẠT ', warn: 'NHẮC', fail: 'HỎNG' } as const;
/** Trả mã thoát: 0 = mọi cửa hàng đạt (hoặc chưa cửa hàng nào nối), 1 = có mục hỏng hoặc không thấy cửa hàng được nêu. */
export async function runSelfCheck(code: string | undefined, log: (line: string) => void): Promise<number> {
  const reports = await checkConnections(code);
  if (!reports.length) { log(code ? `Cửa hàng ${code} chưa nối Open Kế toán` : 'Chưa cửa hàng nào nối Open Kế toán'); return code ? 1 : 0; }
  for (const r of reports) { log(`Cửa hàng ${r.shop}: ${r.ok ? 'ĐẠT' : 'HỎNG'}`); for (const c of r.checks) log(`  ${MARK[c.level]} ${c.code} — ${c.message}`); }
  return reports.every((r) => r.ok) ? 0 : 1;
}

// [2026-12-28 10:18 AM Johnny Chu - Chu Hoàng Anh] L3-DS-NOI — mọi cửa hàng, đã nối hay chưa; chỉ đọc, không gọi Kế toán (open-pos@104b3075:includes/class-tgs-pos-react-shell.php:728 render_network)
export async function listConnections(log: (line: string) => void): Promise<number> {
  // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — đọc danh sách cửa hàng của mọi doanh nghiệp
  const shops = await acrossShops(CONNECTION_CHECK, async (trx) => (await sql<{ code: string; name: string; base_url: string | null; remote: string | null; paused: boolean }>`SELECT t.code, t.name, s.base_url, s.remote_tenant AS remote, s.paused_at IS NOT NULL AS paused
    FROM tenants t LEFT JOIN kiot_accounting_shop s ON s.tenant_id = t.id WHERE t.is_active ORDER BY t.code`.execute(trx)).rows);
  for (const s of shops) log(`${s.code} · ${s.name}: ${s.base_url === null ? 'chưa nối' : `đã nối ${s.base_url} (đơn vị ${s.remote})${s.paused ? ', đang tạm dừng gửi' : ''}`}`);
  log(`${shops.length} cửa hàng, ${shops.filter((s) => s.base_url !== null).length} đã nối`);
  return 0;
}

if (process.argv[1] && /lenh-tu-kiem\.(ts|js)$/.test(process.argv[1])) {
  process.exitCode = process.argv[2] === '--danh-sach' ? await listConnections(console.log) : await runSelfCheck(process.argv[2], console.log);
  await closeDatabase();
}
