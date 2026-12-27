// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — xem: bối cảnh cho form, tìm hàng kèm ĐVT và tồn, danh sách lọc theo mã, lý do, trạng thái, ngày, chi tiết (open-pos tgs-pos/v1 adjustment-export).
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { boDau, EXPORT_REASONS, reasonsMatching } from '@open-kiot/retail-kernel';
import { findItems } from '../ban-hang/doc.js';
import { loadItemHeads, type Tx } from '../ban-hang/nap.js';
import { assertSide, qty } from '../chuyen-kho/nap.js';
import { chiNhanh, khoBanCua } from '../dinh-muc/nap.js';
import { Cn, loadPhieuX, phieuXOut, Ref, STATUS_LABEL, TT, viewPhieuX } from './nap.js';

const PAGE = 50, DAY = z.string().date(), doc = { permission: 'kiot:xuat-dc-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — bốn ô lọc cột còn lại của màn: trạng thái gõ chữ, SL dòng, tổng SL, ngày tạo (class-tgs-pos-ajax-adjustment-export.php:820-862). So theo chữ hiện trên màn.
const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
/** 5/1 ⇒ 05/01 như cột Ngày tạo; gõ dở (12/) thì so nguyên chữ. */
const locNgay = (s: string) => { const m = /^(\d{1,2})\/(\d{1,2})(\/\d{4})?$/.exec(s); return s ? like(m ? `${m[1]!.padStart(2, '0')}/${m[2]!.padStart(2, '0')}${m[3] ?? ''}` : s) : null; };
const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/xuat-dieu-chinh${path}` }, mcp: true, ai: 'read' as const });

export const xuatDcBoiCanhAction = defineAction({
  id: 'kiot.stock-issue.options', title: 'Bối cảnh lập phiếu xuất điều chỉnh', ...doc, expose: get('/boi-canh'), input: z.object({ chi_nhanh: Cn }),
  output: z.object({ shop_name: z.string(), chi_nhanh: z.string(), kho: z.string(), code_preview: z.string(), reasons: z.array(z.object({ code: z.string(), label: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh);
    const shop = (await sql<{ name: string }>`SELECT name FROM tenants WHERE id = ${t}::bigint`.execute(tx)).rows[0]!.name;
    // số phiếu lấy lúc lưu để hai máy không cùng thấy một số
    return { shop_name: shop, chi_nhanh: cn, kho: await khoBanCua(tx, t, cn), code_preview: 'Tự cấp khi lưu', reasons: EXPORT_REASONS.map(([code, label]) => ({ code, label })) };
  },
});

export const xuatDcHangAction = defineAction({
  id: 'kiot.stock-issue.items', title: 'Tìm hàng để xuất điều chỉnh, kèm ĐVT và tồn', ...doc, expose: get('/hang'),
  input: z.object({ chi_nhanh: Cn, q: z.string().trim().max(100).default(''), limit: z.coerce.number().int().min(1).max(100).default(30) }),
  output: z.object({ kho: z.string(), rows: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), units: z.array(z.object({ unit: z.string(), ratio: z.string() })) })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, kho = await khoBanCua(tx, t, await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh));
    const thay = await findItems(tx, t, kho, i.q, i.limit, true), heads = await loadItemHeads(tx, t, thay.map((x) => x.id), kho);
    return { kho, rows: thay.map((x) => { const h = heads.get(x.id)!; return { item_id: x.id, sku: h.sku, name: h.name, unit: h.units[0]!.unit, qty: qty(x.qty), units: h.units.map((u) => ({ unit: u.unit, ratio: u.ratio })) }; }) };
  },
});

interface Row { issue_ref: string; issue_no: string; doc_date: string; kho: string; reason_code: string; reason_label: string; note: string; status: keyof typeof STATUS_LABEL; created_at: Date; created_by_name: string; total_items: number; total_qty: string; total: number }
export const xuatDcListAction = defineAction({
  id: 'kiot.stock-issue.list', title: 'Danh sách phiếu xuất điều chỉnh', ...doc, expose: get(''),
  input: z.object({ chi_nhanh: Cn, code: z.string().trim().max(60).default(''), reason: z.string().trim().max(100).default('').describe('Mã hoặc tên lý do, không cần dấu'), status: TT.optional(), status_text: z.string().trim().max(40).default('').describe('Chữ trên nhãn trạng thái, không cần dấu'), items: z.string().trim().max(20).default('').describe('Có trong số dòng'), quantity: z.string().trim().max(20).default('').describe('Có trong tổng số lượng, dấu thập phân là dấu chấm'), created: z.string().trim().max(20).default('').describe('dd/mm, dd/mm/yyyy hoặc một phần của ngày giờ tạo'),
    from: DAY.optional(), to: DAY.optional(), page: z.coerce.number().int().min(1).default(1) }),
  output: z.object({ chi_nhanh: z.string(), total: z.number(), page: z.number(), pages: z.number(), rows: z.array(z.object({ issue_ref: z.string(), issue_no: z.string(), doc_date: z.string(), kho: z.string(), reason_code: z.string(), reason_label: z.string(), note: z.string(),
    status: TT, status_label: z.string(), created_at: z.string(), created_by_name: z.string(), total_items: z.number(), total_qty: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh), ma = `%${i.code.replace(/[\\%_]/g, '\\$&')}%`, ly = i.reason ? reasonsMatching(i.reason) : null, tt = i.status_text ? TT.options.filter((s) => boDau(STATUS_LABEL[s]).includes(boDau(i.status_text))) : null, [sl, tong, tao] = [i.items ? like(i.items) : null, i.quantity ? like(i.quantity) : null, locNgay(i.created)];
    const { rows } = await sql<Row>`SELECT p.issue_ref, p.issue_no, to_char(p.doc_date, 'YYYY-MM-DD') AS doc_date, p.kho, p.reason_code, p.reason_label, p.note, p.status, p.created_at, p.created_by_name, l.n AS total_items, l.q::text AS total_qty, count(*) OVER ()::int AS total
        FROM kiot_xuat_dc p JOIN LATERAL (SELECT count(*)::int AS n, sum(unit_qty) AS q FROM kiot_xuat_dc_dong d WHERE d.tenant_id = p.tenant_id AND d.issue_id = p.id) l ON true
       WHERE p.tenant_id = ${t}::bigint AND p.chi_nhanh = ${cn} AND p.issue_no ILIKE ${ma} AND (${ly}::text[] IS NULL OR p.reason_code = ANY(${ly}::text[])) AND (${i.status ?? null}::text IS NULL OR p.status = ${i.status ?? null})
         AND (${tt}::text[] IS NULL OR p.status = ANY(${tt}::text[])) AND (${sl}::text IS NULL OR l.n::text LIKE ${sl}) AND (${tong}::text IS NULL OR trim_scale(l.q)::text LIKE ${tong}) AND (${tao}::text IS NULL OR to_char(p.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') LIKE ${tao})
         AND (${i.from ?? null}::date IS NULL OR p.doc_date >= ${i.from ?? null}::date) AND (${i.to ?? null}::date IS NULL OR p.doc_date <= ${i.to ?? null}::date) ORDER BY p.id DESC LIMIT ${PAGE} OFFSET ${(i.page - 1) * PAGE}`.execute(tx);
    const total = rows[0]?.total ?? 0;
    return { chi_nhanh: cn, total, page: i.page, pages: Math.max(1, Math.ceil(total / PAGE)), rows: rows.map(({ total: _t, ...r }) => ({ ...r, total_qty: qty(r.total_qty), status_label: STATUS_LABEL[r.status], created_at: r.created_at.toISOString() })) };
  },
});

export const xuatDcXemAction = defineAction({
  id: 'kiot.stock-issue.get', title: 'Xem một phiếu xuất điều chỉnh', ...doc, expose: get('/phieu/:issue_ref'), input: z.object({ issue_ref: Ref }), output: phieuXOut,
  async handler(ctx, i) {
    const p = await loadPhieuX(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.issue_ref);
    assertSide(ctx.branchScope, { branch: p.chi_nhanh, kho: p.kho });
    return viewPhieuX(p);
  },
});
