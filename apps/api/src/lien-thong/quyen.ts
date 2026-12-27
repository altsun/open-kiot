// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:39 AM Johnny Chu - Chu Hoàng Anh] SR-K2A — một app, hai cách cài (bizcity-platform ADR-0009, chủ duyệt 2026-12-27):
//   cài một mình (app quản người dùng, vai) hoặc nối WordPress + Open Kế toán (Kế toán cấp quyền qua API đồng bộ).
//   Mỗi trục một khoá cài đặt của lõi (bật theo trục, Q-CO-4): bizcity.kiot.authority.users | .roles = app (mặc định) | erp.
//   Tệp này chỉ có luật thuần (không CSDL) để test được: quyết định áp lệnh cấp quyền và suy quyền từ vai Kiot.
import { createHash } from 'node:crypto';
import { roleDef } from '@bizcity/platform/core/roles';
import { Errors } from '@bizcity/platform/core/errors';
import { KIOT_MODULE } from '../authz.js';

export const AXES = ['users', 'roles'] as const;
export type Axis = (typeof AXES)[number];
export type Authority = 'app' | 'erp';
export const AUTHORITY_KEY = (axis: Axis) => `bizcity.kiot.authority.${axis}`;

/** Giá trị lạ ⇒ app: Kiot cài một mình vẫn chạy đủ (không khoá nhầm quản trị cục bộ). */
export const asAuthority = (v: unknown): Authority => (v === 'erp' ? 'erp' : 'app');

/** Lệnh cấp quyền Open Kế toán gửi sang (một người, một phiên bản). */
export interface GrantInput {
  sub: string;
  version: number;
  status: 'active' | 'locked';
  roles: string[];
}

/** Băm nội dung đã chuẩn hoá: cùng phiên bản mà khác nội dung ⇒ xung đột, không âm thầm ghi đè. */
export function grantHash(g: GrantInput): string {
  const roles = [...new Set(g.roles)].sort();
  return createHash('sha256').update(JSON.stringify({ sub: g.sub, version: g.version, status: g.status, roles })).digest('hex');
}

export type GrantDecision = 'apply' | 'duplicate' | 'stale' | 'conflict';

/** Áp theo thứ tự phiên bản: mới hơn ⇒ apply; trùng phiên bản cùng nội dung ⇒ duplicate; cũ hơn ⇒ stale (bỏ); trùng phiên bản khác nội dung ⇒ conflict. */
export function decideGrant(current: { version: number; payloadHash: string } | null, incoming: { version: number; payloadHash: string }): GrantDecision {
  if (!current || incoming.version > current.version) return 'apply';
  if (incoming.version < current.version) return 'stale';
  return incoming.payloadHash === current.payloadHash ? 'duplicate' : 'conflict';
}

/** Quyền của các vai Kiot được cấp (vai do Kiot định nghĩa; Kế toán chỉ chọn vai). Vai lạ hoặc của app khác ⇒ 422, không bỏ qua im lặng. Khoá ⇒ không quyền nào. */
export function permsOfGrant(g: Pick<GrantInput, 'status' | 'roles'>): string[] {
  const out = new Set<string>();
  for (const key of new Set(g.roles)) {
    const def = roleDef(key);
    if (!def || def.app !== KIOT_MODULE) throw Errors.validation(`Vai ${key} không phải vai của Kiot (UNKNOWN_ROLE)`, { field: 'roles', code: 'UNKNOWN_ROLE' });
    for (const p of def.permissions) out.add(p);
  }
  return g.status === 'locked' ? [] : [...out].sort();
}

/** Action danh tính của lõi thuộc từng trục: khi trục giao cho Open Kế toán, ghi tay ở Kiot bị chặn (AXIS_MANAGED_BY_ERP). */
export const AXIS_WRITE_ACTIONS: Readonly<Record<Axis, readonly string[]>> = {
  users: ['core.users.create', 'core.users.update', 'core.users.lock', 'core.users.unlock', 'core.users.invite.resend'],
  roles: ['core.roles.assign', 'core.roles.revoke'],
};

export const axisOfAction = (id: string): Axis | null => AXES.find((a) => AXIS_WRITE_ACTIONS[a].includes(id)) ?? null;
