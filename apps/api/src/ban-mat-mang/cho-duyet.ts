// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — đơn lập lúc mất mạng còn chờ quản lý duyệt thì chưa được làm việc gì tiếp theo: Kế toán chưa nhận đơn nên mọi chứng từ sau nó sẽ treo hoặc lệch.
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { printedNoOf } from '../ban-hang/so-phieu.js';
import { reasonOut } from './ly-do.js';

export const PENDING_CODE = 'SALE_PENDING_REVIEW';
export const pendingMessage = (saleNo: string): string => `Đơn ${saleNo} lập lúc mất mạng đang chờ quản lý duyệt: duyệt xong rồi mới làm tiếp được`;
/** Đơn (bảng hay tên gọi tắt `s`) còn chờ duyệt. */
export const pendingOf = (s: 's' | 'kiot_sale') => sql<boolean>`EXISTS (SELECT 1 FROM kiot_don_mat_mang d WHERE d.tenant_id = ${sql.ref(`${s}.tenant_id`)} AND d.sale_id = ${sql.ref(`${s}.id`)} AND d.review_status = 'pending')`;

/** Gọi sau khi đã khoá đơn. */
export async function assertReviewed(tx: Tx, t: string, saleId: string): Promise<void> {
  const r = (await sql<{ sale_no: string }>`SELECT s.sale_no FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.id = ${saleId}::bigint AND ${pendingOf('s')}`.execute(tx)).rows[0];
  if (r) throw Errors.conflict(pendingMessage(r.sale_no), { code: PENDING_CODE, sale_no: r.sale_no });
}

export const offlineOut = z.object({ created_at: z.string(), received_at: z.string(), printed_no: z.string(), cashier_name: z.string(), sent_by_name: z.string(), seller_unverified: z.boolean(), reasons: z.array(reasonOut), review_status: z.enum(['', 'pending', 'approved']) });
type Offline = z.infer<typeof offlineOut>;
/** Phần "lập lúc mất mạng" của một đơn; null = đơn có mạng. */
export async function offlineOf(tx: Tx, t: string, saleId: string): Promise<Offline | null> {
  const r = (await sql<Omit<Offline, 'created_at' | 'received_at'> & { created_at: Date; received_at: Date }>`SELECT d.created_at, d.received_at, ${printedNoOf('s')} AS printed_no, s.created_by_name AS cashier_name, d.sent_by_name, d.seller_unverified, d.reasons, d.review_status
    FROM kiot_don_mat_mang d JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.id = d.sale_id WHERE d.tenant_id = ${t}::bigint AND d.sale_id = ${saleId}::bigint`.execute(tx)).rows[0];
  return r ? { ...r, created_at: r.created_at.toISOString(), received_at: r.received_at.toISOString() } : null;
}
