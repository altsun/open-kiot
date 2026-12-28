// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:49 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — tiền ship thu hộ của đơn: công tắc, tách khỏi phần thu, ghi và đọc lại. Theo open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:357-361. Phiếu sang Kế toán (thu tiền khách, chuyển sang tiền giữ hộ) do bên gửi chứng từ lập từ `ship` của bản chứng từ.
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { fromScaled, splitShip, toScaled, type PaymentInput, type ShipPart } from '@open-kiot/retail-kernel';
import { SHIP_COLLECT_KEY, switchOn } from './cai-dat.js';
import { money } from './doc.js';
import type { Tx } from './nap.js';

export const shipOut = z.object({ amount: z.string(), payments: z.array(z.object({ method: z.string(), amount: z.string() })) });
export type Ship = z.infer<typeof shipOut>;
const sum = (xs: readonly { amount: string }[]) => fromScaled(xs.reduce((t, x) => t + toScaled(x.amount, 2), 0n), 2);

/** Tách tiền ship khỏi phần khách trả. Không gửi tiền ship thì giữ nguyên. */
export async function takeShip<P extends PaymentInput>(tx: Tx, t: string, payments: P[], o: { ship?: string; exchange: boolean; qrWait: boolean; debt?: string }): Promise<{ payments: P[]; parts: ShipPart[]; change?: string }> {
  if (o.ship === undefined || !/[1-9]/.test(o.ship)) return { payments, parts: [] };
  if (!(await switchOn(tx as never, t, SHIP_COLLECT_KEY))) throw Errors.validation('Cửa hàng chưa bật tiền ship thu hộ: bỏ tiền ship khỏi đơn', { code: 'SHIP_COLLECT_OFF' });
  if (o.exchange) throw Errors.validation('Đổi hàng không thu tiền ship thu hộ', { code: 'EXCHANGE_NO_SHIP' });
  const r = splitShip(payments, o.ship, { qrWait: o.qrWait, ...(o.debt === undefined ? {} : { debt: o.debt }) });
  return { payments: r.payments, parts: r.ship, change: r.change };
}
export const viewShip = (parts: readonly ShipPart[]): Ship | null => (parts.length ? { amount: sum(parts), payments: parts.map((p) => ({ method: p.method, amount: p.amount })) } : null);

export async function recordShip(tx: Tx, t: string, docRef: string, parts: readonly ShipPart[]): Promise<void> {
  for (const [i, p] of parts.entries()) await sql`INSERT INTO kiot_sale_ship (tenant_id, sale_id, seq, method_code, amount, tendered)
    SELECT ${t}::bigint, s.id, ${i + 1}, ${p.method}, ${p.amount}::numeric, ${p.tendered ?? null}::numeric FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef}`.execute(tx);
}
/** Tiền ship của đơn đã lập, kèm tiền thối của khoản chỉ có tiền ship. */
export async function shipOf(tx: Tx, t: string, saleId: string): Promise<{ ship: Ship | null; change: string }> {
  const r = (await sql<{ method: string; amount: string; change: string }>`SELECT method_code AS method, amount::text, (coalesce(tendered, amount) - amount)::text AS change FROM kiot_sale_ship WHERE tenant_id = ${t}::bigint AND sale_id = ${saleId}::bigint ORDER BY seq`.execute(tx)).rows;
  return { ship: viewShip(r.map((x) => ({ method: x.method, amount: money(x.amount) }))), change: sum(r.map((x) => ({ amount: x.change }))) };
}
