// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:25 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — một ý định trả tiền chỉ ra một đơn, dù đi đường có mạng hay gửi bù. Lớp chống trùng của lõi tính theo từng action và so nội dung, nên không chặn được hai đường.
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';

export interface Recorded { sale_id: string; sale_no: string }
/** Xếp hàng theo khoá ý định rồi tìm đơn đã ghi. Khoá giữ tới hết giao dịch: yêu cầu thứ hai chờ yêu cầu thứ nhất xong. */
export async function lockIntent(tx: Tx, t: string, key: string): Promise<Recorded | null> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.y-dinh:${t}:${key}`}, 0))`.execute(tx);
  return (await sql<Recorded>`SELECT doc_ref AS sale_id, sale_no FROM kiot_sale WHERE tenant_id = ${t}::bigint AND intent_key = ${key}`.execute(tx)).rows[0] ?? null;
}
/** Chốt đơn có mạng: khoá đã ra đơn thì từ chối, không lập đơn thứ hai. */
export async function claimIntent(ctx: Pick<ActionContext, 'data' | 'tenant'>, key: string | undefined): Promise<void> {
  if (!key) return;
  const done = await lockIntent(ctx.data.tx as unknown as Tx, ctx.tenant.id, key);
  if (done) throw Errors.conflict(`Lần trả tiền này đã ghi thành đơn ${done.sale_no}`, { code: 'SALE_ALREADY_RECORDED', ...done });
}
