// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:59 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — xem, đặt, bỏ mốc khoá sổ của từng chi nhánh. Hệ cũ hỏi một mật khẩu chung; ở đây là quyền sửa cấu hình kèm lý do. Không nhận mốc ở tương lai, vì như vậy đơn chưa bán cũng bị khoá.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { LABEL, lockForSetting } from './chan.js';

const PATH = '/api/v1/kiot/cai-dat/khoa-so';
const row = z.object({ branch: z.string(), at: z.string().describe('Giờ Việt Nam, YYYY-MM-DDTHH:MM:SS; trống = không khoá'), label: z.string(), reason: z.string(), by: z.string(), changed_at: z.string().nullable() });
export type BookRow = z.infer<typeof row>;
export async function booksOf(ctx: Pick<ActionContext, 'data' | 'tenant' | 'branchScope'>): Promise<BookRow[]> {
  const t = ctx.tenant.id;
  const { rows } = await sql<Omit<BookRow, 'changed_at'> & { changed_at: Date | null }>`SELECT b.branch, coalesce(to_char(k.closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS'), '') AS at, coalesce(${LABEL}, '') AS label,
      coalesce(k.reason, '') AS reason, coalesce(k.updated_by_name, '') AS by, k.updated_at AS changed_at
    FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_khoa_so k ON k.tenant_id = ${t}::bigint AND k.chi_nhanh = b.branch ORDER BY b.branch`.execute(ctx.data.tx as unknown as Tx);
  return rows.filter((r) => !ctx.branchScope || ctx.branchScope.includes(r.branch)).map((r) => ({ ...r, changed_at: r.changed_at?.toISOString() ?? null }));
}

export const bookCloseListAction = defineAction({
  id: 'kiot.book-close.list', title: 'Xem mốc khoá sổ của các chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(row) }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ items: await booksOf(ctx) }),
});

export const bookCloseSetAction = defineAction({
  id: 'kiot.book-close.set', title: 'Đặt hoặc bỏ mốc khoá sổ của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), at: z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?)?$/, 'Mốc khoá sổ phải có đủ ngày và giờ').describe('Giờ Việt Nam; trống = bỏ khoá'), reason: z.string().trim().min(3).max(300) }), output: row,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.book-close', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, find = async () => (await booksOf(ctx)).find((r) => r.branch === i.branch);
    if (!(await find())) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    await lockForSetting(tx, t);
    const text = i.at.length === 16 ? `${i.at}:00` : i.at, at = text ? new Date(`${text}+07:00`) : null;
    // 30/02 được máy đổi thành 02/03: đọc ngược lại phải ra đúng chữ đã gõ
    if (at && (Number.isNaN(at.getTime()) || new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 19) !== text)) throw Errors.validation('Ngày giờ không có thật', { code: 'TIME_INVALID', field: 'at' });
    if (at) {
      const late = (await sql<{ late: boolean }>`SELECT ${at}::timestamptz > clock_timestamp() AS late`.execute(tx)).rows[0]!.late;
      if (late) throw Errors.validation('Mốc khoá sổ không được ở tương lai', { code: 'TIME_FUTURE', field: 'at' });
    }
    await sql`INSERT INTO kiot_khoa_so (tenant_id, chi_nhanh, closed_at, reason, updated_by, updated_by_name) VALUES (${t}::bigint, ${i.branch}, ${at}, ${i.reason}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET closed_at = excluded.closed_at, reason = excluded.reason, updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now()`.execute(tx);
    return (await find())!;
  },
});
