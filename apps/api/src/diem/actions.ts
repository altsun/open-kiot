// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — điểm thành viên: xem và lưu chương trình (mỗi lần lưu một phiên bản, bản cũ giữ nguyên), xem điểm của khách ở quầy. Theo open-ketoan@e387cf7f4:modules/loyalty/api/actions/{program-get,policy-save,customer-get}.ts.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { CODE } from '../actions/khach.js';
import { money as points } from '../ban-hang/doc.js';
import { findCustomers } from '../ban-hang/khach.js';
import type { Tx } from '../ban-hang/nap.js';
import { activeVouchers } from './doi-diem.js';
import { checkProgram, programIn } from './luat.js';
import { currentProgram, pointHistory, pointsOf } from './so-diem.js';

const PATH = '/api/v1/kiot/diem/chuong-trinh';
const programOut = z.object({ version: z.number(), content: programIn, updated_by: z.string(), updated_at: z.string().nullable() });

export const pointProgramGetAction = defineAction({
  id: 'kiot.loyalty.program-get', title: 'Xem chương trình điểm thành viên',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural', input: z.object({}), output: programOut,
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: (ctx) => currentProgram(ctx.data.tx as unknown as Tx, ctx.tenant.id),
});

export const pointProgramSaveAction = defineAction({
  id: 'kiot.loyalty.program-save', title: 'Lưu chương trình điểm thành viên',
  permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  /** `base_version` = phiên bản đang xem lúc sửa (chưa có gì: 0). */
  input: programIn.extend({ base_version: z.number().int().min(0) }), output: programOut,
  expose: { http: { method: 'POST', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, { base_version, ...content }) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cur = await currentProgram(tx, t);
    const stale = () => Errors.conflict('Chương trình điểm vừa được người khác sửa: tải lại rồi sửa tiếp', { code: 'VERSION_CONFLICT', version: cur.version });
    if (cur.version !== base_version) throw stale();
    const findings = checkProgram(content, cur.content);
    if (findings.length) throw Errors.validation(findings[0]!.message, { code: findings[0]!.code, findings });
    const ids = [...new Set(content.policies.flatMap((p) => [...p.items, ...(p.kind === 'gift' ? p.rewards : [])].map((r) => r.item_id)))];
    const found = new Set((await sql<{ id: string }>`SELECT id FROM cc_items WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[])`.execute(tx)).rows.map((r) => r.id));
    const missing = ids.filter((x) => !found.has(x));
    if (missing.length) throw Errors.validation('Có mặt hàng không nằm trong danh mục', { code: 'ITEM_UNKNOWN', items: missing });
    const { rows } = await sql`INSERT INTO kiot_point_program (tenant_id, version, content, created_by, created_by_name)
      VALUES (${t}::bigint, ${base_version + 1}, ${JSON.stringify(content)}::jsonb, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)}) ON CONFLICT (tenant_id, version) DO NOTHING RETURNING id`.execute(tx);
    if (!rows.length) throw stale();
    return currentProgram(tx, t);
  },
});

export const customerPointsAction = defineAction({
  id: 'kiot.customer.points', title: 'Điểm, hạng và lịch sử điểm của khách',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', input: z.object({ code: CODE }),
  output: z.object({ partner_code: z.string(), partner_name: z.string(), enabled: z.boolean(), label: z.string(), balance: z.string(), available: z.string(), total_earned: z.string(),
    tier: z.object({ key: z.string(), name: z.string(), multiplier: z.string() }), next_tier: z.object({ name: z.string(), points: z.string() }).nullable(),
    /** Lô hết hạn sớm nhất trong 30 ngày tới. */
    expiring_soon: z.object({ points: z.string(), at: z.string() }).nullable(),
    /** Voucher đổi điểm khách còn dùng được. */
    vouchers: z.array(z.object({ code: z.string(), name: z.string(), discount_type: z.string(), discount_value: z.string(), max_discount: z.string(), min_order: z.string(), expires_at: z.string().nullable() })),
    history: z.array(z.object({ kind: z.string(), points: z.string(), at: z.string(), expires_at: z.string().nullable(), sale_no: z.string().nullable(), return_no: z.string().nullable(), note: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/khach/:code/diem' }, mcp: false, ai: 'read' },
  async handler(ctx, { code }) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, c = (await findCustomers(tx, t, { code }))[0];
    if (!c) throw Errors.notFound(`khách ${code}`);
    const { next, toNext, soon, tier, ...p } = await pointsOf(tx, t, code);
    return { partner_code: c.code, partner_name: c.name, ...p, balance: points(p.balance), total_earned: points(p.total_earned), tier: { key: tier.key, name: tier.name, multiplier: tier.multiplier },
      next_tier: next && { name: next.name, points: toNext }, expiring_soon: soon,
      vouchers: (await activeVouchers(tx, t, code)).map((v) => ({ code: v.code, name: v.name, discount_type: v.type, discount_value: points(v.value), max_discount: points(v.max), min_order: points(v.min_order), expires_at: v.expires_at?.toISOString() ?? null })),
      history: (await pointHistory(tx, t, code)).map((h) => ({ ...h, points: points(h.points), at: h.at.toISOString(), expires_at: h.expires_at?.toISOString() ?? null })) };
  },
});
