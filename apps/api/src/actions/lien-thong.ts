// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:39 AM Johnny Chu - Chu Hoàng Anh] SR-K2A — liên thông quyền với Open Kế toán (bizcity-platform ADR-0009 "Một app, hai cách cài"):
//   kiot.lien-thong.get / set: xem, đổi chủ quản từng trục (users, roles) giữa app (cài một mình) và erp (Open Kế toán).
//   kiot.lien-thong.cap-quyen: cửa nhận lệnh cấp quyền của Kế toán (khoá máy có quyền kiot:lien-thong-nhan); áp theo (sub, version), bỏ bản cũ, đóng khi không chắc.
//   kiot.lien-thong.quyen-cua: quyền Kế toán đã cấp cho một sub (màn quản trị + móc đăng nhập WordPress khi lõi có handler SSO, open-silk #1007).
//   Tạm thời ở app cho tới khi lõi có bộ nghe sự kiện quản trị (ADR-0009 CO-3); khi có, chuyển sang lõi, không giữ hai đường.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { getSetting, setSetting } from '@bizcity/platform/core/settings';
import { revokeSessions } from '@bizcity/platform/core/auth-session';
import { AUTHORITY_KEY, AXES, asAuthority, decideGrant, grantHash, permsOfGrant, type Authority, type Axis } from '../lien-thong/quyen.js';

type Db = Parameters<typeof getSetting>[0];
const BASE = '/api/v1/kiot/lien-thong';
const Sub = z.string().regex(/^(wp|biz):[0-9]{1,18}$/).describe('Danh tính WordPress (spine §2): wp:<id> hoặc biz:<id>');
const Auth = z.enum(['app', 'erp']);
const Roles = z.array(z.string().regex(/^[a-z][a-z0-9_]{1,40}$/)).max(20);

/** Chủ quản hiện tại của mọi trục. */
export async function authorities(db: Db, tenantId: string): Promise<Record<Axis, Authority>> {
  const out = {} as Record<Axis, Authority>;
  for (const a of AXES) out[a] = asAuthority((await getSetting(db, tenantId, AUTHORITY_KEY(a))).value);
  return out;
}

const modeOf = (a: Record<Axis, Authority>): 'standalone' | 'connected' | 'mixed' => (AXES.every((x) => a[x] === 'app') ? 'standalone' : AXES.every((x) => a[x] === 'erp') ? 'connected' : 'mixed');
const authOut = z.object({ mode: z.enum(['standalone', 'connected', 'mixed']), users: Auth, roles: Auth });

export const lienThongGetAction = defineAction({
  id: 'kiot.lien-thong.get', title: 'Xem chế độ liên thông quyền với Open Kế toán',
  permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: authOut,
  expose: { http: { method: 'GET', path: BASE }, mcp: false, ai: 'read' },
  async handler(ctx) {
    const a = await authorities(ctx.data.tx as unknown as Db, ctx.tenant.id);
    return { mode: modeOf(a), ...a };
  },
});

export const lienThongSetAction = defineAction({
  id: 'kiot.lien-thong.set', title: 'Đổi chủ quản một trục quyền (Kiot tự quản hoặc Open Kế toán)',
  permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ axis: z.enum(AXES), to: Auth, reason: z.string().min(3).max(500) }),
  output: authOut,
  expose: { http: { method: 'PUT', path: BASE }, mcp: false, ai: 'deny' },
  async handler(ctx, input) {
    const db = ctx.data.tx as unknown as Db;
    await setSetting(db, { tenantId: ctx.tenant.id, actor: ctx.actor.id, can: (p) => ctx.can(p as `${string}:${string}`) },
      AUTHORITY_KEY(input.axis), { value: input.to, reason: input.reason });
    const a = await authorities(db, ctx.tenant.id);
    await ctx.events.emit('kiot.authority.changed', { axis: input.axis, to: input.to }, { subject: `kiot-authority:${input.axis}` });
    return { mode: modeOf(a), ...a };
  },
});

const grantOut = z.object({
  result: z.enum(['applied', 'duplicate', 'stale']), sub: z.string(), version: z.number(),
  status: z.enum(['active', 'locked']), roles: z.array(z.string()), perms: z.array(z.string()), sessions_revoked: z.number(),
});

interface GrantRow { version: string; status: 'active' | 'locked'; roles: string[]; perms: string[]; payload_hash: string }

export const lienThongCapQuyenAction = defineAction({
  id: 'kiot.lien-thong.cap-quyen', title: 'Nhận lệnh cấp quyền từ Open Kế toán',
  permission: 'kiot:lien-thong-nhan', effect: 'write', idempotency: 'natural', sideEffects: ['settings'],
  input: z.object({ sub: Sub, version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER), status: z.enum(['active', 'locked']), roles: Roles }),
  output: grantOut,
  expose: { http: { method: 'POST', path: `${BASE}/cap-quyen` }, mcp: false, ai: 'deny' },
  async handler(ctx, input) {
    const db = ctx.data.tx as unknown as Db;
    const tenantId = ctx.tenant.id;
    const a = await authorities(db, tenantId);
    if (a.users !== 'erp' && a.roles !== 'erp') {
      throw Errors.conflict('Kiot đang chạy một mình: chưa trục nào giao cho Open Kế toán', { code: 'NOT_CONNECTED', hint: 'Quản trị Kiot đổi chủ quản ở Cài đặt › Liên thông' });
    }
    // Trục còn do Kiot quản ⇒ Kế toán không được đổi phần đó (không âm thầm bỏ qua)
    if (a.roles !== 'erp' && input.roles.length) throw Errors.conflict('Trục vai vẫn do Kiot quản', { code: 'AXIS_NOT_ERP', axis: 'roles' });
    if (a.users !== 'erp' && input.status === 'locked') throw Errors.conflict('Trục tài khoản vẫn do Kiot quản', { code: 'AXIS_NOT_ERP', axis: 'users' });
    const perms = permsOfGrant(input);
    const roles = [...new Set(input.roles)].sort();
    const payloadHash = grantHash(input);
    const cur = (await sql<GrantRow>`SELECT version::text, status, roles, perms, payload_hash FROM kiot_erp_grant
      WHERE tenant_id = ${tenantId}::bigint AND sub = ${input.sub} FOR UPDATE`.execute(db as never)).rows[0];
    const d = decideGrant(cur ? { version: Number(cur.version), payloadHash: cur.payload_hash } : null, { version: input.version, payloadHash });
    if (d === 'conflict') throw Errors.conflict(`Phiên bản ${input.version} của ${input.sub} đã nhận với nội dung khác`, { code: 'VERSION_CONFLICT' });
    if (d !== 'apply') {
      return { result: d, sub: input.sub, version: Number(cur!.version), status: cur!.status, roles: cur!.roles, perms: cur!.perms, sessions_revoked: 0 };
    }
    await sql`INSERT INTO kiot_erp_grant (tenant_id, sub, version, status, roles, perms, payload_hash, applied_by)
      VALUES (${tenantId}::bigint, ${input.sub}, ${input.version}, ${input.status}, ${roles}::text[], ${perms}::text[], ${payloadHash}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, sub) DO UPDATE SET version = EXCLUDED.version, status = EXCLUDED.status, roles = EXCLUDED.roles, perms = EXCLUDED.perms,
        payload_hash = EXCLUDED.payload_hash, applied_by = EXCLUDED.applied_by, applied_at = now()`.execute(db as never);
    // Người đã đăng nhập Kiot: quyền đổi ⇒ thu hồi phiên ngay để lần sau nhận quyền mới (đóng khi không chắc). Khoá ⇒ tắt tài khoản cục bộ.
    // Ghi thẳng users.is_active là tạm (lõi chưa có hàm khoá theo sub — ADR-0009 CO-3); chỉ đụng người có external_sub khớp.
    const u = (await sql<{ id: string }>`SELECT id::text FROM users WHERE tenant_id = ${tenantId}::bigint AND external_sub = ${input.sub}`.execute(db as never)).rows[0];
    let revoked = 0;
    if (u) {
      if (a.users === 'erp') await sql`UPDATE users SET is_active = ${input.status === 'active'} WHERE tenant_id = ${tenantId}::bigint AND id = ${u.id}::bigint`.execute(db as never);
      revoked = await revokeSessions(db, { userId: u.id }, 'admin');
    }
    await ctx.events.emit('kiot.erp.grant.applied', { sub: input.sub, version: input.version, status: input.status, roles }, { subject: `erp-sub:${input.sub}` });
    return { result: 'applied' as const, sub: input.sub, version: input.version, status: input.status, roles, perms, sessions_revoked: revoked };
  },
});

/** Quyền Kế toán đã cấp cho một sub, dùng làm trần khi cấp phiên đăng nhập WordPress. Chưa từng được cấp hoặc bị khoá ⇒ [] (không quyền nào). */
export async function erpSessionPerms(db: Db, tenantId: string, sub: string): Promise<string[]> {
  const r = (await sql<{ status: string; perms: string[] }>`SELECT status, perms FROM kiot_erp_grant WHERE tenant_id = ${tenantId}::bigint AND sub = ${sub}`.execute(db as never)).rows[0];
  return r && r.status === 'active' ? r.perms : [];
}

export const lienThongQuyenCuaAction = defineAction({
  id: 'kiot.lien-thong.quyen-cua', title: 'Xem quyền Open Kế toán đã cấp cho một người',
  permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sub: Sub }),
  output: z.object({ sub: z.string(), granted: z.boolean(), version: z.number().nullable(), status: z.enum(['active', 'locked', 'none']), roles: z.array(z.string()), session_perms: z.array(z.string()) }),
  expose: { http: { method: 'GET', path: `${BASE}/quyen-cua` }, mcp: false, ai: 'read' },
  async handler(ctx, input) {
    const db = ctx.data.tx as unknown as Db;
    const r = (await sql<GrantRow>`SELECT version::text, status, roles, perms, payload_hash FROM kiot_erp_grant WHERE tenant_id = ${ctx.tenant.id}::bigint AND sub = ${input.sub}`.execute(db as never)).rows[0];
    return { sub: input.sub, granted: Boolean(r), version: r ? Number(r.version) : null, status: (r?.status ?? 'none') as 'active' | 'locked' | 'none', roles: r?.roles ?? [], session_perms: await erpSessionPerms(db, ctx.tenant.id, input.sub) };
  },
});
