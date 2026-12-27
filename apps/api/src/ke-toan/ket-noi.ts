// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:32 AM Johnny Chu - Chu Hoàng Anh] P4-2 — kết nối Open Kế toán của một cửa hàng: địa chỉ, tenant đầu kia, khoá API (bí mật của lõi), tạm dừng, ngắt mạch. Mỗi cửa hàng một mạch riêng.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { dbAfterMs } from '@bizcity/platform/core/events';
import { registerModuleSecrets, secretsFor, type SecretDecl } from '@bizcity/platform/core/secrets';
import type { Tx } from '../ban-hang/nap.js';
import { retryDelayMs } from './trang-thai.js';

export const API_KEY_SECRET = 'kiot.accounting-api-key';
export const KIOT_SECRETS: readonly SecretDecl[] = [{ name: API_KEY_SECRET, scope: 'tenant', label: 'Khoá API Open Kế toán' }];
registerModuleSecrets('kiot', KIOT_SECRETS);

/** Hỏng liên tiếp chừng này lần thì ngắt mạch cửa hàng; sau đó mỗi lần mở thử chỉ gửi một chứng từ. */
export const BREAKER_THRESHOLD = 3;

export interface ShopConnection {
  base_url: string; remote_tenant: string; enabled: boolean; connected_at: Date; paused_at: Date | null; pause_reason: string;
  failures: number; open_until: Date | null; last_ok_at: Date | null;
  /** Đang được phép gọi (bật, không tạm dừng, mạch không ngắt) — theo giờ CSDL. */
  ready: boolean;
}

export async function shopConnection(tx: Tx, tenantId: string): Promise<ShopConnection | null> {
  const { rows } = await sql<ShopConnection>`SELECT base_url, remote_tenant, enabled, connected_at, paused_at, pause_reason, failures, open_until, last_ok_at,
      (enabled AND paused_at IS NULL AND (open_until IS NULL OR open_until <= clock_timestamp())) AS ready
    FROM kiot_accounting_shop WHERE tenant_id = ${tenantId}::bigint`.execute(tx);
  return rows[0] ?? null;
}

const PRIVATE_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\]|[a-z0-9-]+)$/;
/** Chỉ nhận gốc địa chỉ; ngoài mạng nội bộ phải là https vì khoá API đi trong header. */
export function normalizeBaseUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw Errors.validation('Địa chỉ Open Kế toán không hợp lệ', { code: 'BASE_URL_INVALID' }); }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password || u.search || u.hash || u.pathname !== '/') {
    throw Errors.validation('Địa chỉ chỉ gồm https://tên-miền, không kèm đường dẫn hay tài khoản', { code: 'BASE_URL_INVALID' });
  }
  if (u.protocol === 'http:' && !PRIVATE_HOST.test(u.hostname)) throw Errors.validation('Ngoài mạng nội bộ phải dùng https', { code: 'BASE_URL_INSECURE' });
  return u.origin;
}

/** Lưu kết nối (đã kiểm tenant đầu kia). Đổi địa chỉ / khoá ⇒ bỏ tạm dừng và đóng mạch. connected_at giữ mốc nối đầu tiên. */
export async function saveConnection(tx: Tx, tenantId: string, c: { baseUrl: string; remoteTenant: string; apiKey?: string }, actor: string): Promise<void> {
  await sql`INSERT INTO kiot_accounting_shop (tenant_id, base_url, remote_tenant, updated_by) VALUES (${tenantId}::bigint, ${normalizeBaseUrl(c.baseUrl)}, ${c.remoteTenant}, ${actor})
    ON CONFLICT (tenant_id) DO UPDATE SET base_url = EXCLUDED.base_url, remote_tenant = EXCLUDED.remote_tenant, enabled = true, paused_at = NULL, pause_reason = '',
      failures = 0, open_until = NULL, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(tx);
  if (c.apiKey) await secretsFor(tx as never, { tenantId, module: 'kiot', actor, declared: KIOT_SECRETS }).set(API_KEY_SECRET, c.apiKey);
}

export const readApiKey = (tx: Tx, tenantId: string): Promise<string | null> =>
  secretsFor(tx as never, { tenantId, module: 'kiot', actor: 'system:kiot.accounting-delivery', declared: KIOT_SECRETS, readOnly: true }).get(API_KEY_SECRET);

export async function pauseShop(tx: Tx, tenantId: string, reason: string, actor: string): Promise<void> {
  await sql`UPDATE kiot_accounting_shop SET paused_at = coalesce(paused_at, now()), pause_reason = ${reason.slice(0, 300)}, updated_by = ${actor}, updated_at = now()
    WHERE tenant_id = ${tenantId}::bigint`.execute(tx);
}
export async function resumeShop(tx: Tx, tenantId: string, actor: string): Promise<void> {
  await sql`UPDATE kiot_accounting_shop SET paused_at = NULL, pause_reason = '', failures = 0, open_until = NULL, updated_by = ${actor}, updated_at = now()
    WHERE tenant_id = ${tenantId}::bigint`.execute(tx);
}

/** Ghi kết quả một lần gọi vào mạch của cửa hàng: được ⇒ đóng mạch; hỏng đủ ngưỡng ⇒ ngắt, lùi 2 / 4 / 8 / 15 phút. */
export async function recordShopCall(tx: Tx, tenantId: string, ok: boolean, rnd: number = Math.random()): Promise<void> {
  if (ok) {
    await sql`UPDATE kiot_accounting_shop SET failures = 0, open_until = NULL, last_ok_at = now() WHERE tenant_id = ${tenantId}::bigint`.execute(tx);
    return;
  }
  const { rows } = await sql<{ failures: number }>`UPDATE kiot_accounting_shop SET failures = failures + 1 WHERE tenant_id = ${tenantId}::bigint RETURNING failures`.execute(tx);
  const n = rows[0]?.failures ?? 0;
  if (n < BREAKER_THRESHOLD) return;
  await sql`UPDATE kiot_accounting_shop SET open_until = ${dbAfterMs(retryDelayMs(n - BREAKER_THRESHOLD + 1, rnd))} WHERE tenant_id = ${tenantId}::bigint`.execute(tx);
}
