// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:36 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — cấp trước dải số phiếu cho một quầy, một người lập, một ca. PORT open-ketoan@e387cf7f4:modules/pos (dải số của máy bán dự phòng); số lấy từ đúng bộ đếm của đơn có mạng nên không trùng.
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { capabilitiesOf } from '@open-kiot/retail-kernel';
import { openCaOf, requireShift } from '../actions/ca.js';
import { cutoverAt } from '../ban-hang/cai-dat.js';
import { shopNow } from '../ban-hang/khuyen-mai.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { nextSaleNo } from '../ma-phieu/cap-so.js';
import { assertOfflineOn, BASE } from './cong-tac.js';

export const MAX_AGE_HOURS = 168, FUTURE_MINUTES = 5;
/** Hạn của dải: 7 ngày, không quá hết năm Việt Nam vì số phiếu đếm theo năm. */
export function expiryOf(issued: Date): Date {
  const year = Number(shopNow(issued).date.slice(0, 4));
  return new Date(Math.min(issued.getTime() + MAX_AGE_HOURS * 3_600_000, Date.parse(`${year + 1}-01-01T00:00:00+07:00`)));
}

export const offlineRangeAction = defineAction({
  id: 'kiot.offline.range', title: 'Cấp dải số phiếu để bán khi mất mạng', permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({
    quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), count: z.number().int().min(1).max(50).describe('Số phiếu của dải, gồm cả số trả lại'),
    device: z.string().trim().min(1).max(64), return_codes: z.array(z.string().min(1).max(40)).max(50).default([]),
  }),
  output: z.object({ range_id: z.string(), quay: z.string(), codes: z.array(z.string()), issued_at: z.string(), expires_at: z.string(), cashier: z.object({ id: z.string(), name: z.string() }), ca_id: z.string().nullable() }),
  expose: { http: { method: 'POST', path: `${BASE}/dai-so` }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  evidence: { objectType: 'kiot.offline-range', objectId: (_i, o) => o.range_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    await assertOfflineOn(ctx);
    const quay = await loadQuay(tx, t, i.quay);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    const { state } = await cutoverAt(tx as never, t, quay.id);
    if (!capabilitiesOf(state).sell) throw Errors.conflict(`Quầy ${quay.code} đang ở trạng thái chuyển đổi "${state}": Kiot chưa được bán`, { code: 'CUTOVER_NO_SELL', state, quay: quay.code });
    const ca = await openCaOf(tx, t, quay.id);
    if (!ca && (await requireShift(tx as never, t))) throw Errors.conflict(`Quầy ${quay.code} chưa mở ca — mở ca rồi mới lấy số phiếu`, { code: 'SHIFT_REQUIRED', quay: quay.code });
    const now = new Date(), end = expiryOf(now), date = shopNow(now).date, id = ulidFrom(now.getTime(), crypto.getRandomValues(new Uint8Array(10))), name = ctx.actor.name.slice(0, 200);
    await sql`INSERT INTO kiot_dai_so (tenant_id, id, quay_id, device, ca_id, cashier, cashier_name, nam, issued_at, expires_at)
      VALUES (${t}::bigint, ${id}, ${quay.id}::bigint, ${i.device}, ${ca?.id ?? null}::bigint, ${ctx.actor.id}, ${name}, ${Number(date.slice(0, 4))}, ${now}, ${end})`.execute(tx);
    // Chỉ nhận lại số của chính máy này ở quầy này, cùng năm, chưa có đơn nào dùng.
    // [2026-12-30 06:10 PM Johnny Chu - Chu Hoàng Anh] P-OFF-SUA — chọn một lần rồi mới đổi (MATERIALIZED): để trong FROM thì PostgreSQL có thể chạy lại phần chọn cho từng dòng, LIMIT thành vô nghĩa và nhận lại quá count
    const back = i.return_codes.length === 0 ? [] : (await sql<{ code: string }>`WITH old AS MATERIALIZED (
        SELECT x.code FROM kiot_dai_so_ma x JOIN kiot_dai_so d ON d.tenant_id = x.tenant_id AND d.id = x.dai_so
         WHERE x.tenant_id = ${t}::bigint AND x.code = ANY(${i.return_codes}::text[]) AND d.quay_id = ${quay.id}::bigint AND d.device = ${i.device} AND d.nam = ${Number(date.slice(0, 4))}
           AND NOT EXISTS (SELECT 1 FROM kiot_sale s WHERE s.tenant_id = x.tenant_id AND (s.sale_no = x.code OR s.printed_no = x.code))
         ORDER BY length(x.code), x.code LIMIT ${i.count} FOR UPDATE OF x)
      UPDATE kiot_dai_so_ma m SET dai_so = ${id} FROM old WHERE m.tenant_id = ${t}::bigint AND m.code = old.code RETURNING m.code`.execute(tx)).rows.map((r) => r.code);
    const codes = back.sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    const fresh: string[] = [];
    while (codes.length + fresh.length < i.count) fresh.push(await nextSaleNo(ctx, quay, date));
    if (fresh.length) await sql`INSERT INTO kiot_dai_so_ma (tenant_id, code, dai_so) SELECT ${t}::bigint, c, ${id} FROM unnest(${fresh}::text[]) c`.execute(tx);
    return { range_id: id, quay: quay.code, codes: [...codes, ...fresh], issued_at: now.toISOString(), expires_at: end.toISOString(), cashier: { id: ctx.actor.id, name: ctx.actor.name }, ca_id: ca?.id ?? null };
  },
});
