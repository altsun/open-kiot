// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — ghi chú phiếu và từng dòng sau khi xuất; nhật ký thay đổi 10 ngày đọc từ các bản chứng từ đã lưu (open-pos save_notes, transfer_log).
//   Ghi chú không đổi tồn nên không phát sự kiện, không đổi người sửa gần nhất: người duyệt ghi chú xong vẫn duyệt xuất được.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { diffSummary, transferDiff, transferEvent, type TransferShot } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { fundBranch } from '../quy/nap.js';
import { ghi, post, TransferRef, viec, xong } from './actions.js';
import { loadPhieu, phiaXem, viewPhieu } from './nap.js';

const LOG_DAYS = 10;
export const chuyenKhoGhiChuAction = defineAction({
  id: 'kiot.transfer.note', title: 'Lưu ghi chú phiếu chuyển kho và từng dòng', permission: 'kiot:chuyen-kho-lap', ...ghi, expose: post('/ghi-chu'),
  input: z.object({ transfer_ref: TransferRef, note: z.string().trim().max(1000).optional(), lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), note: z.string().trim().max(500) })).max(500).default([]) }),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await loadPhieu(v.tx, v.t, i.transfer_ref, true), side = phiaXem(p, ctx.branchScope);
    if (p.status === 'cancelled' || p.status === 'rejected') throw Errors.conflict('Phiếu đã đóng: không sửa ghi chú', { code: 'TRANSFER_STATE' });
    const doi = new Map(i.lines.map((l) => [l.line_key, l.note]));
    for (const k of doi.keys()) if (!p.lines.some((l) => l.line_key === k)) throw Errors.validation(`Dòng ${k} không có trong phiếu`, { code: 'LINE_UNKNOWN' });
    const khac = p.lines.filter((l) => doi.has(l.line_key) && doi.get(l.line_key) !== l.note), note = i.note ?? p.note;
    if (!khac.length && note === p.note) return viewPhieu(p, side);
    for (const l of khac) await sql`UPDATE kiot_chuyen_kho_dong SET note = ${doi.get(l.line_key)!} WHERE tenant_id = ${v.t}::bigint AND transfer_id = ${p.id}::bigint AND line_key = ${l.line_key}`.execute(v.tx);
    await sql`UPDATE kiot_chuyen_kho SET note = ${note}, version = version + 1, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
    return xong(ctx, v, i.transfer_ref, null, side);
  },
});

interface Ban extends TransferShot { lines: (TransferShot['lines'][number] & { name: string; unit: string })[] }
const change = z.object({ k: z.string(), sku: z.string(), from: z.string(), to: z.string() });
export const chuyenKhoNhatKyAction = defineAction({
  id: 'kiot.transfer.log', title: 'Nhật ký thay đổi phiếu chuyển kho 10 ngày gần nhất', permission: 'kiot:chuyen-kho-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ chi_nhanh: z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional(), limit: z.coerce.number().int().min(20).max(500).default(300) }),
  output: z.object({ chi_nhanh: z.string(), retention_days: z.number(), count: z.number(), rows: z.array(z.object({ transfer_ref: z.string(), transfer_no: z.string(), version: z.number(), direction: z.enum(['in', 'out']), at: z.string(), by: z.string(),
    event: z.string(), tone: z.string(), by_name: z.string(), title: z.string(), detail: z.string(), reason: z.string(), diff: z.array(change), lines: z.array(z.object({ sku: z.string(), name: z.string(), unit: z.string(), qty_base: z.string() })) })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/chuyen-kho/nhat-ky' }, mcp: true, ai: 'read' },
  branchOf: async (ctx, i) => (await fundBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.chi_nhanh)) || null,
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, me = await fundBranch(tx, t, i.chi_nhanh);
    // bên nhận chưa thấy phiếu nháp nên cũng không thấy việc làm trên phiếu nháp
    const { rows } = await sql<{ ref: string; no: string; version: number; sau: Ban; truoc: Ban | null; by: string; by_name: string; at: Date; di: boolean }>`
      SELECT v.doc_ref AS ref, c.transfer_no AS no, v.version, v.snapshot AS sau, u.snapshot AS truoc, v.created_by AS by, coalesce(n.full_name, v.created_by) AS by_name, v.created_at AS at, c.from_branch IS NOT DISTINCT FROM ${me} AS di
        FROM kiot_chuyen_kho c JOIN document_versions v ON v.tenant_id = c.tenant_id AND v.doc_ref = c.transfer_ref
        LEFT JOIN document_versions u ON u.tenant_id = v.tenant_id AND u.doc_ref = v.doc_ref AND u.version = v.version - 1
        LEFT JOIN users n ON n.tenant_id = v.tenant_id AND 'user:' || n.id::text = v.created_by
       WHERE c.tenant_id = ${t}::bigint AND v.created_at >= now() - make_interval(days => ${LOG_DAYS})
         AND (c.from_branch = ${me} OR (c.to_branch = ${me} AND v.snapshot->>'status' <> 'draft' AND NOT (v.snapshot->>'status' = 'cancelled' AND u.snapshot->>'status' = 'draft')))
       ORDER BY v.id DESC LIMIT ${i.limit}`.execute(tx);
    return { chi_nhanh: me, retention_days: LOG_DAYS, count: rows.length, rows: rows.map((r) => {
      const diff = transferDiff(r.truoc, r.sau), e = transferEvent(r.truoc, r.sau), cuoi = r.sau.receipts.at(-1);
      const ly = e.event === 'cancelled' || e.event === 'rejected' ? (r.sau.close_reason ?? '') : ['received', 'received_short', 'settled'].includes(e.event) ? (cuoi?.note ?? '') : '';
      return { transfer_ref: r.ref, transfer_no: r.no, version: r.version, direction: r.di ? 'out' as const : 'in' as const, at: r.at.toISOString(), by: r.by, by_name: r.by_name, ...e, diff, reason: ly, lines: r.sau.lines.map((l) => ({ sku: l.sku, name: l.name, unit: l.unit, qty_base: l.qty_base })),
        detail: [diffSummary(diff), `${r.sau.lines.length} dòng hàng`, ly ? `Lý do: ${ly}` : ''].filter(Boolean).join(' · ') };
    }) };
  },
});
