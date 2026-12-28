// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — bài đào tạo nhân viên: máy bán đọc (kiot.training.list), quyền cấu hình ghi (kiot.training.save). Theo open-pos@104b3075:includes/class-tgs-pos-backoffice-rest.php:350-411; OpenPOS đọc một bảng chung cả mạng website, Kiot mỗi cửa hàng một bộ bài.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';

const PATH = '/api/v1/kiot/dao-tao', chu = (max: number) => z.string().trim().max(max), ten = (max: number) => chu(max).min(1);
/** Chỉ nhận liên kết web: javascript:, data: không lọt tới thẻ a của máy bán. */
const LINK = z.string().trim().url().max(2000).refine((u) => /^https?:\/\//i.test(u), 'Liên kết phải bắt đầu bằng http:// hoặc https://');
/** Mã video từ liên kết YouTube (?v=… hoặc youtu.be/…); không nhận ra thì rỗng. */
export function youtubeId(url: string): string {
  const id = (/[?&]v=([^&#]+)/.exec(url) ?? /youtu\.be\/([^?#]+)/.exec(url))?.[1] ?? '';
  return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : '';
}
const faqs = z.array(z.object({ question: ten(500), answer: chu(5000) })).max(50).default([]);
const resources = z.array(z.object({ title: ten(300), type: chu(50).default(''), url: LINK })).max(50).default([]);
const lesson = z.object({ title: ten(300), youtube_url: chu(500).default('').refine((u) => u === '' || youtubeId(u) !== '', 'Không nhận ra video YouTube trong liên kết'), description: chu(10000).default(''), faqs, resources });
const tabsIn = z.array(z.object({ title: ten(200), lessons: z.array(lesson).max(100) })).min(1).max(50);
const tabsOut = z.array(z.object({ title: z.string(), lessons: z.array(z.object({ title: z.string(), youtube_id: z.string(), description: z.string(),
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })), resources: z.array(z.object({ title: z.string(), type: z.string(), url: z.string() })) })) }));

export const daoTaoListAction = defineAction({
  id: 'kiot.training.list', title: 'Bài đào tạo nhân viên của cửa hàng', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(z.object({ code: z.string(), title: z.string(), type: z.string(), tabs: tabsOut })) }),
  expose: { http: { method: 'GET', path: PATH }, mcp: true, ai: 'read' },
  async handler(ctx) {
    const tx = ctx.data.tx as unknown as Tx;
    const { rows } = await sql<{ code: string; title: string; type: string; tabs: z.infer<typeof tabsIn> }>`SELECT code, title, type, tabs FROM kiot_dao_tao WHERE tenant_id = ${ctx.tenant.id}::bigint AND active ORDER BY sort_order, code`.execute(tx);
    return { items: rows.map((r) => ({ ...r, tabs: r.tabs.map((t) => ({ title: t.title, lessons: t.lessons.map(({ youtube_url, ...l }) => ({ ...l, youtube_id: youtubeId(youtube_url) })) })) })) };
  },
});

/** Mốc sửa gần nhất: hai người cùng soạn thì người lưu sau phải tải lại. */
const PHIEN = sql.raw("to_char(kiot_dao_tao.updated_at AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISSUS')");
export const daoTaoSoanAction = defineAction({
  id: 'kiot.training.drafts', title: 'Mọi bài đào tạo để soạn, gồm bài đang ẩn', permission: 'kiot:cau-hinh-sua', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(z.object({ code: z.string(), title: z.string(), type: z.string(), sort_order: z.number(), active: z.boolean(), version: z.string(), tabs: tabsIn })) }),
  expose: { http: { method: 'GET', path: `${PATH}/soan` }, mcp: false, ai: 'deny' },
  async handler(ctx) {
    const { rows } = await sql<{ code: string; title: string; type: string; sort_order: number; active: boolean; version: string; tabs: z.infer<typeof tabsIn> }>`SELECT code, title, type, sort_order, active, ${PHIEN} AS version, tabs
      FROM kiot_dao_tao WHERE tenant_id = ${ctx.tenant.id}::bigint ORDER BY sort_order, code`.execute(ctx.data.tx as unknown as Tx);
    return { items: rows };
  },
});

export const daoTaoSaveAction = defineAction({
  id: 'kiot.training.save', title: 'Thêm hoặc sửa một bài đào tạo', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ code: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Mã bài: chữ, số, dấu . _ -, tối đa 40 ký tự'), title: ten(200), type: chu(100).default(''), sort_order: z.number().int().min(0).max(100000).default(100), active: z.boolean().default(true), tabs: tabsIn,
    based_on: z.string().max(40).optional().describe('Phiên bản đang sửa; rỗng = bài mới; bỏ trống = ghi đè không hỏi') }),
  output: z.object({ code: z.string(), created: z.boolean() }),
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx;
    const { rows } = await sql<{ created: boolean }>`INSERT INTO kiot_dao_tao (tenant_id, code, title, type, sort_order, active, tabs, created_by, updated_by)
      VALUES (${ctx.tenant.id}::bigint, ${i.code}, ${i.title}, ${i.type}, ${i.sort_order}, ${i.active}, ${JSON.stringify(i.tabs)}::jsonb, ${ctx.actor.id}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, code) DO UPDATE SET title = excluded.title, type = excluded.type, sort_order = excluded.sort_order, active = excluded.active, tabs = excluded.tabs, updated_by = excluded.updated_by, updated_at = now()
        WHERE ${i.based_on ?? null}::text IS NULL OR ${PHIEN} = ${i.based_on ?? null}::text
      RETURNING (xmax = 0) AS created`.execute(tx);
    if (!rows[0]) {
      if (i.based_on === '') throw Errors.conflict(`Mã bài ${i.code} đã có. Chọn mã khác hoặc mở bài đó để sửa`, { code: 'TRAINING_EXISTS' });
      throw Errors.conflict('Bài này vừa được người khác sửa. Tải lại rồi sửa tiếp', { code: 'TRAINING_CHANGED' });
    }
    return { code: i.code, created: rows[0].created };
  },
});
