// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:57 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — xem: danh mục cho form, tìm hàng kèm tồn kho xuất, danh sách, chi tiết (open-pos deNghiKetoan.ts; tgs-pos/v1 transfer-requests).
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { REQUEST_STATUS_LABEL, requestDayBlocked, stockFirst, unitPriceOf, wholeDong, type RequestStatus } from '@open-kiot/retail-kernel';
import { findItems } from '../ban-hang/doc.js';
import { loadItemHeads, type Tx } from '../ban-hang/nap.js';
import { qty } from '../chuyen-kho/nap.js';
import { chiNhanh, khoBanCua } from '../dinh-muc/nap.js';
import { today } from '../quy/nap.js';
import { loRa } from '../ton-kho/lo-dong.js';
import { lam, loadDeNghi, LY_DO, noiNhan, xemDeNghi } from './nap.js';

export const PERM_DUYET = 'kiot:de-nghi-chuyen-duyet' as const;
export const Ref = z.string().regex(/^kiot\.transfer-request:[0-9A-HJKMNP-TV-Z]{26}$/), Cn = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/);
const TT = z.enum(['pending', 'approved', 'converted', 'rejected', 'cancelled']), DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), n = z.string().nullable(), PAGE = 50;
const doc = { permission: 'kiot:de-nghi-chuyen-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/de-nghi-chuyen${path}` }, mcp: true, ai: 'read' as const });
export const deNghiOut = z.object({ request_ref: z.string(), request_no: z.string(), version: z.number(), doc_date: z.string(), from_branch: z.string(), from_kho: z.string(), to_branch: n, to_kho: z.string(), status: TT, status_label: z.string(),
  partner_code: z.string(), partner_name: z.string(), reason_code: z.string(), reason_label: z.string(), note: z.string(), close_reason: z.string(), created_by: z.string(), created_by_name: z.string(), decided_by: n, total_qty: z.string(),
  transfer: z.object({ transfer_ref: z.string(), transfer_no: z.string(), status: z.string() }).nullable(),
  lines: z.array(z.object({ line_key: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty_base: z.string(), stock_at: n, note: z.string(), ...loRa })) });

export const deNghiDanhMucAction = defineAction({
  id: 'kiot.transfer-request.options', title: 'Danh mục cho form đề nghị điều chuyển', ...doc, expose: get('/danh-muc'), input: z.object({ chi_nhanh: Cn.optional() }),
  output: z.object({ chi_nhanh: z.string(), kho: z.string(), staff_name: z.string(), can_approve: z.boolean(), receive: z.array(z.object({ chi_nhanh: n, kho: z.string(), is_parent: z.boolean() })), reasons: z.array(z.object({ code: z.string(), label: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh);
    return { chi_nhanh: cn, kho: await khoBanCua(tx, t, cn), staff_name: ctx.actor.name ?? ctx.actor.id, can_approve: ctx.can(PERM_DUYET), receive: await noiNhan(tx, t, cn), reasons: [...LY_DO] };
  },
});

/** Một mã khớp nhiều mặt hàng thì trả hết: người hỏi phải thấy là không rõ. */
async function dungMa(tx: Tx, t: string, kho: string, codes: string): Promise<{ id: string; qty: string; barcodes: string[] }[]> {
  const ma = [...new Set(codes.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))];
  return (await sql<{ id: string; qty: string; barcodes: string[] }>`SELECT i.id, coalesce(b.qty_base, 0)::text AS qty, ARRAY(SELECT c.code FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind = 'barcode' AND c.valid_to IS NULL ORDER BY c.id) AS barcodes
      FROM cc_items i LEFT JOIN kiot_stock_balance b ON b.tenant_id = i.tenant_id AND b.item_id = i.id AND b.kho = ${kho}
     WHERE i.tenant_id = ${t}::bigint AND i.status <> 'retired' AND (upper(i.code) = ANY(${ma}::text[]) OR EXISTS (SELECT 1 FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind IN ('sku', 'barcode') AND c.valid_to IS NULL AND upper(c.code) = ANY(${ma}::text[])))
     ORDER BY i.code`.execute(tx)).rows;
}

export const deNghiHangAction = defineAction({
  id: 'kiot.transfer-request.items', title: 'Tìm hàng kèm tồn kho xuất để đề nghị điều chuyển', ...doc, expose: get('/hang'),
  input: z.object({ chi_nhanh: Cn.optional(), q: z.string().trim().max(100).default(''), codes: z.string().trim().max(2000).optional().describe('Khớp đúng mã hàng hoặc mã vạch, không phân biệt hoa thường, cách nhau dấu phẩy'), limit: z.coerce.number().int().min(1).max(100).default(20) }),
  output: z.object({ kho: z.string(), items: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), barcodes: z.array(z.string()), price: z.string(), units: z.array(z.object({ unit: z.string(), ratio: z.string(), price: z.string() })) })) }),
  async handler(ctx, i) {
    if (!i.q && !i.codes) throw Errors.validation('Cần chữ tìm hoặc danh sách mã', { code: 'QUERY_REQUIRED' });
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, kho = await khoBanCua(tx, t, await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh));
    const thay = i.codes ? await dungMa(tx, t, kho, i.codes) : stockFirst(await findItems(tx, t, kho, i.q, 200), i.limit), heads = await loadItemHeads(tx, t, thay.map((x) => x.id), kho);
    return { kho, items: thay.map((x) => { const h = heads.get(x.id)!, u = h.units[0]!.unit; return { item_id: x.id, sku: h.sku, name: h.name, unit: u, qty: qty(x.qty), barcodes: x.barcodes, price: wholeDong(unitPriceOf(h, u)), units: h.units.map((y) => ({ unit: y.unit, ratio: y.ratio, price: wholeDong(unitPriceOf(h, y.unit)) })) }; }) };
  },
});

interface Row { request_ref: string; request_no: string; doc_date: string; from_branch: string; to_branch: string | null; to_kho: string; status: RequestStatus; note: string; line_count: number; total_qty: string; created_by_name: string; transfer_ref: string | null; transfer_no: string | null; total: number }
export const deNghiListAction = defineAction({
  id: 'kiot.transfer-request.list', title: 'Danh sách đề nghị điều chuyển đi và về', ...doc, expose: get(''),
  input: z.object({ chi_nhanh: Cn.optional(), from: DAY.optional(), to: DAY.optional(), status: TT.optional(), q: z.string().trim().max(100).default(''), from_branch: Cn.optional(), to_branch: Cn.optional(), page: z.coerce.number().int().min(1).default(1) }),
  output: z.object({ chi_nhanh: z.string(), total: z.number(), page: z.number(), pages: z.number(), items: z.array(z.object({ request_ref: z.string(), request_no: z.string(), doc_date: z.string(), from_branch: z.string(), to_branch: n, to_kho: z.string(),
    status: TT, status_label: z.string(), note: z.string(), line_count: z.number(), total_qty: z.string(), created_by_name: z.string(), transfer_ref: n, transfer_no: n, editable: z.boolean(), can_decide: z.boolean() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, me = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh), p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`, duyet = ctx.can(PERM_DUYET), v = (x: string | undefined) => x || null;
    const { rows } = await sql<Row>`SELECT d.request_ref, d.request_no, to_char(d.doc_date, 'YYYY-MM-DD') AS doc_date, d.from_branch, d.to_branch, d.to_kho, d.status, d.note, l.n AS line_count, l.q::text AS total_qty, d.created_by_name, d.transfer_ref, c.transfer_no, count(*) OVER ()::int AS total
        FROM kiot_de_nghi_chuyen d JOIN LATERAL (SELECT count(*)::int AS n, sum(qty_base) AS q FROM kiot_de_nghi_chuyen_dong l WHERE l.tenant_id = d.tenant_id AND l.request_id = d.id) l ON true
        LEFT JOIN kiot_chuyen_kho c ON c.tenant_id = d.tenant_id AND c.transfer_ref = d.transfer_ref
       WHERE d.tenant_id = ${t}::bigint AND (d.from_branch = ${me} OR d.to_branch = ${me}) AND (${v(i.from)}::date IS NULL OR d.doc_date >= ${v(i.from)}::date) AND (${v(i.to)}::date IS NULL OR d.doc_date <= ${v(i.to)}::date)
         AND (${v(i.status)}::text IS NULL OR d.status = ${v(i.status)}) AND (${v(i.from_branch)}::text IS NULL OR d.from_branch = ${v(i.from_branch)}) AND (${v(i.to_branch)}::text IS NULL OR d.to_branch = ${v(i.to_branch)})
         AND (${i.q} = '' OR d.request_no ILIKE ${p} OR d.note ILIKE ${p}) ORDER BY d.doc_date DESC, d.id DESC LIMIT ${PAGE} OFFSET ${(i.page - 1) * PAGE}`.execute(tx);
    const total = rows[0]?.total ?? 0;
    return { chi_nhanh: me, total, page: i.page, pages: Math.max(1, Math.ceil(total / PAGE)), items: rows.map(({ total: _t, ...r }) => ({ ...r, total_qty: qty(r.total_qty), status_label: REQUEST_STATUS_LABEL[r.status],
      editable: r.status === 'pending' && r.from_branch === me && !requestDayBlocked(r.doc_date, today(), duyet && !ctx.branchScope), can_decide: duyet && r.status === 'pending' && (!ctx.branchScope || lam(ctx.branchScope, r.to_branch)) })) };
  },
});

export const deNghiXemAction = defineAction({
  id: 'kiot.transfer-request.get', title: 'Xem một đề nghị điều chuyển', ...doc, expose: get('/phieu/:request_ref'), input: z.object({ request_ref: Ref }), output: deNghiOut,
  handler: async (ctx, i) => xemDeNghi(await loadDeNghi(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.request_ref), ctx.branchScope),
});
