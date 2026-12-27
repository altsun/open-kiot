// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:01 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — ai được dùng máy bán ở một quầy: xem người dùng kèm quyền, cấp, thu hồi, bật và tắt giới hạn. PORT open-pos@104b3075:includes/class-tgs-pos-site-permission.php:363-500. Không ngoại lệ cho chủ cửa hàng: đã giới hạn thì ai cũng phải có tên. Khác hệ cũ: chưa có ai trong danh sách thì không bật được, để quầy không bị khoá hết.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { quayBranch, type Tx } from '../ban-hang/nap.js';

const PATH = '/api/v1/kiot/cai-dat/nguoi-quay';
const quay = z.string().regex(/^[A-Z0-9_.-]{1,20}$/);
const state = z.object({ limited: z.boolean().describe('false = ai có quyền bán cũng dùng được'), allowed: z.number().int() });
const user = z.object({ id: z.string(), name: z.string(), email: z.string(), active: z.boolean(), allowed: z.boolean(), counters: z.array(z.string()).describe('Các quầy có giới hạn mà người này được dùng') });
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;

/** Danh sách hiệu lực: đang giới hạn thì là dòng chưa lưu trữ, đang mở thì là dòng chờ bật. */
async function stateOf(ctx: ActionContext, code: string): Promise<z.infer<typeof state>> {
  const { rows } = await sql<{ on: number; wait: number }>`SELECT count(*) FILTER (WHERE archived_at IS NULL)::int AS on, count(*) FILTER (WHERE archived_at IS NOT NULL AND cho_bat)::int AS wait
    FROM kiot_quay_nguoi WHERE tenant_id = ${ctx.tenant.id}::bigint AND quay = ${code}`.execute(txOf(ctx));
  const r = rows[0]!;
  return { limited: r.on > 0, allowed: r.on || r.wait };
}
/** Khoá dòng quầy để hai người cùng sửa không làm danh sách rỗng khi đang giới hạn. */
async function lockCounter(ctx: ActionContext, code: string): Promise<void> {
  const { rows } = await sql`SELECT 1 FROM kiot_quay WHERE tenant_id = ${ctx.tenant.id}::bigint AND code = ${code} AND archived_at IS NULL FOR UPDATE`.execute(txOf(ctx));
  if (!rows.length) throw Errors.notFound(`quầy ${code}`);
}
const branchOf = async (ctx: ActionContext, i: { quay: string }) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay);

export const counterUsersAction = defineAction({
  id: 'kiot.counter-user.list', title: 'Xem ai được dùng máy bán ở quầy', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay, q: z.string().max(100).default(''), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(200).default(50) }),
  output: state.extend({ users: z.array(user), total: z.number().int(), page: z.number().int(), size: z.number().int() }),
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'deny' }, branchOf,
  async handler(ctx, i) {
    const t = ctx.tenant.id, like = `%${i.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`, now = await stateOf(ctx, i.quay);
    const { rows } = await sql<z.infer<typeof user> & { total: number }>`
      SELECT u.id::text AS id, coalesce(u.full_name, '') AS name, u.email, u.is_active AS active, count(*) OVER ()::int AS total,
        EXISTS (SELECT 1 FROM kiot_quay_nguoi n WHERE n.tenant_id = u.tenant_id AND n.quay = ${i.quay} AND n.nguoi = 'user:' || u.id AND CASE WHEN ${now.limited} THEN n.archived_at IS NULL ELSE n.archived_at IS NOT NULL AND n.cho_bat END) AS allowed,
        coalesce((SELECT array_agg(n.quay ORDER BY n.quay) FROM kiot_quay_nguoi n JOIN kiot_quay q ON q.tenant_id = n.tenant_id AND q.code = n.quay AND q.archived_at IS NULL
          WHERE n.tenant_id = u.tenant_id AND n.nguoi = 'user:' || u.id AND n.archived_at IS NULL), '{}') AS counters
      FROM users u WHERE u.tenant_id = ${t}::bigint AND (u.full_name ILIKE ${like} OR u.email ILIKE ${like})
      ORDER BY lower(coalesce(u.full_name, u.email)), u.id LIMIT ${i.size} OFFSET ${(i.page - 1) * i.size}`.execute(txOf(ctx));
    return { ...now, users: rows.map(({ total: _total, ...u }) => u), total: rows[0]?.total ?? 0, page: i.page, size: i.size };
  },
});

export const counterUserSetAction = defineAction({
  id: 'kiot.counter-user.set', title: 'Cấp hoặc thu hồi quyền dùng máy bán ở quầy', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ quay, user_id: z.string().regex(/^\d{1,18}$/), allow: z.boolean() }), output: state,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf, evidence: { objectType: 'kiot.counter-user', objectId: (i) => `${i.quay}:${i.user_id}` },
  async handler(ctx, i) {
    await lockCounter(ctx, i.quay);
    const t = ctx.tenant.id, tx = txOf(ctx), who = `user:${i.user_id}`, now = await stateOf(ctx, i.quay);
    if (i.allow) {
      const { rows } = await sql`SELECT 1 FROM users WHERE tenant_id = ${t}::bigint AND id = ${i.user_id}::bigint`.execute(tx);
      if (!rows.length) throw Errors.notFound(`người dùng ${i.user_id}`);
      await sql`INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by, archived_at, cho_bat) VALUES (${t}::bigint, ${i.quay}, ${who}, ${ctx.actor.id}, CASE WHEN ${now.limited} THEN NULL ELSE now() END, ${!now.limited})
        ON CONFLICT (tenant_id, quay, nguoi) DO UPDATE SET archived_at = excluded.archived_at, cho_bat = excluded.cho_bat, updated_at = now()`.execute(tx);
    } else {
      const { rows } = await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_quay_nguoi WHERE tenant_id = ${t}::bigint AND quay = ${i.quay} AND archived_at IS NULL AND nguoi <> ${who}`.execute(tx);
      if (now.limited && rows[0]!.n === 0) throw Errors.validation('Đây là người cuối cùng trong danh sách. Tắt giới hạn nếu muốn mở quầy cho mọi người', { code: 'LAST_COUNTER_USER' });
      await sql`UPDATE kiot_quay_nguoi SET archived_at = coalesce(archived_at, now()), cho_bat = false, updated_at = now() WHERE tenant_id = ${t}::bigint AND quay = ${i.quay} AND nguoi = ${who}`.execute(tx);
    }
    return stateOf(ctx, i.quay);
  },
});

export const counterLimitAction = defineAction({
  id: 'kiot.counter-user.limit', title: 'Bật hoặc tắt giới hạn người dùng máy bán ở quầy', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ quay, on: z.boolean() }), output: state, expose: { http: { method: 'PUT', path: `${PATH}/gioi-han` }, mcp: false, ai: 'deny' }, branchOf,
  evidence: { objectType: 'kiot.counter-user', objectId: (i) => i.quay },
  async handler(ctx, i) {
    await lockCounter(ctx, i.quay);
    const t = ctx.tenant.id, now = await stateOf(ctx, i.quay);
    if (now.limited === i.on) return now;
    if (i.on && !now.allowed) throw Errors.validation('Chưa chọn ai cho quầy này. Cấp quyền cho ít nhất một người rồi bật giới hạn', { code: 'COUNTER_LIST_EMPTY' });
    if (i.on) await sql`UPDATE kiot_quay_nguoi SET archived_at = NULL, cho_bat = false, updated_at = now() WHERE tenant_id = ${t}::bigint AND quay = ${i.quay} AND cho_bat`.execute(txOf(ctx));
    else await sql`UPDATE kiot_quay_nguoi SET archived_at = now(), cho_bat = true, updated_at = now() WHERE tenant_id = ${t}::bigint AND quay = ${i.quay} AND archived_at IS NULL`.execute(txOf(ctx));
    return stateOf(ctx, i.quay);
  },
});
