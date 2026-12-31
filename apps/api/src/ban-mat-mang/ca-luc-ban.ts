// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-30 05:58 PM Johnny Chu - Chu Hoàng Anh] P-OFF-SUA — MM-3: ca của đơn lập lúc mất mạng tính theo giờ lập (BAN-MAT-MANG-v1 mục 8), không theo ca lúc cấp dải số.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';

/** Ca của quầy bao giờ lập đơn; null = lúc đó không có ca nào mở. Giữ khoá để ca không chốt giữa chừng: hoặc ca chốt thấy đơn này, hoặc đơn này thấy ca đã chốt. */
export async function shiftAt(tx: Tx, t: string, quayId: string, at: Date): Promise<{ id: string; status: 'open' | 'closed' } | null> {
  return (await sql<{ id: string; status: 'open' | 'closed' }>`SELECT id::text, status FROM kiot_ca WHERE tenant_id = ${t}::bigint AND quay_id = ${quayId}::bigint AND opened_at <= ${at} AND (closed_at IS NULL OR closed_at >= ${at})
    ORDER BY opened_at DESC LIMIT 1 FOR SHARE`.execute(tx)).rows[0] ?? null;
}
