// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:00 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — kiot.accounting-sale.list, .get: màn Đơn hàng xem phiếu bán lẻ kế toán lập của chi nhánh quầy. Chỉ đọc bản sao; không có đường ghi. ADAPT open-pos@104b3075:includes/class-tgs-pos-ketoan-orders-rest.php:73.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { counterForRead } from '../ban-hang/doc.js';
import { quayBranch, type Tx } from '../ban-hang/nap.js';
import { KEEP_DAYS } from './keo.js';
import type { LedgerLine } from './phieu.js';

const QUAY = z.string().regex(/^[A-Z0-9_.-]{1,20}$/), DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Như OpenPOS (MAX_ROWS). */
const MAX_ROWS = 2000;
const row = { doc_id: z.string(), doc_no: z.string(), business_date: z.string(), created_at: z.string(), partner_code: z.string(), partner_name: z.string(), partner_phone: z.string(),
  /** Khách có trong danh mục ở Kiot: chỉ khi đó mới bán tiếp cho khách được. */ in_catalog: z.boolean(),
  total: z.string(), paid: z.string(), debt: z.string(), items: z.string(), payments: z.array(z.object({ method: z.string(), amount: z.string() })), channel: z.string() };

interface Row { doc_id: string; doc_no: string; business_date: string; created_at: Date; partner_code: string; partner_name: string; partner_phone: string; in_catalog: boolean; total: string; paid: string; debt: string; items: string; payments: { method: string; amount: string }[]; channel: string; before_tax: string; tax: string; note: string; lines: LedgerLine[] }

/** Số điện thoại: của danh mục khách, không có thì mã khách khi chính nó là số điện thoại. */
const read = async (tx: Tx, t: string, branch: string, f: { from: string | null; to: string | null } | { doc: string }): Promise<Row[]> => (await sql<Row>`
  SELECT d.doc_id, d.doc_no, to_char(d.doc_date, 'YYYY-MM-DD') AS business_date, d.created_at, d.partner_code, coalesce(nullif(d.partner_name, ''), p.name, '') AS partner_name,
         coalesce(nullif(p.phone, ''), CASE WHEN d.partner_code ~ '^0[0-9]{9}$' THEN d.partner_code END, '') AS partner_phone, p.id IS NOT NULL AS in_catalog,
         trim_scale(d.total)::text AS total, trim_scale(d.paid)::text AS paid, trim_scale(d.total - d.paid)::text AS debt, trim_scale(d.before_tax)::text AS before_tax, trim_scale(d.tax)::text AS tax,
         (SELECT trim_scale(coalesce(sum((l->>'qty')::numeric), 0))::text FROM jsonb_array_elements(d.lines) l) AS items, d.payments, d.channel, d.note, d.lines
    FROM kiot_ban_ke_toan d LEFT JOIN cc_partners p ON p.tenant_id = d.tenant_id AND p.code = d.partner_code AND p.archived_at IS NULL AND p.kind <> 'supplier'
   WHERE d.tenant_id = ${t}::bigint AND d.chi_nhanh = ${branch} AND ${'doc' in f ? sql`d.doc_id = ${f.doc}` : sql`(${f.from}::date IS NULL OR d.doc_date >= ${f.from}::date) AND (${f.to}::date IS NULL OR d.doc_date <= ${f.to}::date)`}
   ORDER BY d.created_at DESC, d.doc_id LIMIT ${MAX_ROWS + 1}`.execute(tx)).rows;
const head = ({ lines: _l, before_tax: _b, tax: _t, note: _n, ...r }: Row) => ({ ...r, created_at: r.created_at.toISOString() });

export const ledgerSaleListAction = defineAction({
  id: 'kiot.accounting-sale.list', title: 'Phiếu bán lẻ kế toán lập',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, from: DAY.optional(), to: DAY.optional() }),
  output: z.object({ /** Cửa hàng có nối Kế toán và đã từng hỏi phiếu. */ linked: z.boolean(), items: z.array(z.object(row)), truncated: z.boolean(),
    /** Lần đọc được gần nhất; bản sao chỉ có phiếu từ ngày covered_from. */ synced_at: z.string().nullable(), covered_from: z.string().nullable(), problem: z.enum(['', 'permission', 'missing', 'unreachable', 'bad_rows']) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/phieu-ban-ke-toan' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    if (input.from && input.to && input.from > input.to) throw Errors.validation('Ngày bắt đầu sau ngày kết thúc', { code: 'RANGE_INVALID' });
    const quay = await counterForRead(tx, t, input.quay, ctx.actor.id), branch = await quayBranch(tx, t, quay.code);
    const m = (await sql<{ ok_at: Date | null; covered_from: string | null; problem: 'missing' }>`SELECT ok_at, CASE WHEN covered_from IS NOT NULL THEN to_char(greatest(covered_from, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ${KEEP_DAYS - 1}::int), 'YYYY-MM-DD') END AS covered_from, problem FROM kiot_ban_ke_toan_moc WHERE tenant_id = ${t}::bigint`.execute(tx)).rows[0];
    const rows = m && branch ? await read(tx, t, branch, { from: input.from ?? null, to: input.to ?? null }) : [];
    return { linked: Boolean(m), items: rows.slice(0, MAX_ROWS).map(head), truncated: rows.length > MAX_ROWS, synced_at: m?.ok_at?.toISOString() ?? null, covered_from: m?.covered_from ?? null, problem: m?.problem ?? '' as const };
  },
});

export const ledgerSaleGetAction = defineAction({
  id: 'kiot.accounting-sale.get', title: 'Xem một phiếu bán kế toán lập',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, doc_id: z.string().regex(/^[0-9A-Za-z-]{1,64}$/) }),
  output: z.object({ ...row, before_tax: z.string(), tax: z.string(), note: z.string(), lines: z.array(z.object({ line_key: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), unit_price: z.string(), discount: z.string(), gross: z.string(), is_gift: z.boolean() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/phieu-ban-ke-toan/:doc_id' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    const quay = await counterForRead(tx, t, input.quay, ctx.actor.id), branch = await quayBranch(tx, t, quay.code);
    const d = branch ? (await read(tx, t, branch, { doc: input.doc_id }))[0] : undefined;
    if (!d) throw Errors.notFound('phiếu bán kế toán');
    return { ...head(d), before_tax: d.before_tax, tax: d.tax, note: d.note, lines: d.lines };
  },
});
