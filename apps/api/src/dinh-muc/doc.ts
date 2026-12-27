// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:42 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — xem: bối cảnh, gợi ý định mức kèm tốc độ bán, bán từng ngày, danh sách và chi tiết phiếu (open-pos hai màn Đăng ký max).
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { avgPerDay, DEFAULT_WINDOW_DAYS, MAX_STATUS_LABEL, type MaxStatus } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { assertSide, sumQty } from '../chuyen-kho/nap.js';
import { timMotHang } from '../ton-kho/nap.js';
import { banTheoNgay, chiNhanh, goiY, khoBan, khoBanCua, loadPhieuDM, xemPhieuDM } from './nap.js';

export const PERM_DUYET = 'kiot:ton-max-duyet' as const;
export const Ref = z.string().regex(/^kiot\.stock-max:[0-9A-HJKMNP-TV-Z]{26}$/), Cn = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/);
const TT = z.enum(['draft', 'submitted', 'approved', 'cancelled']), KIND = z.enum(['existing', 'new_item']), PAGE = 50;
const WINDOW = z.coerce.number().int().min(1).max(90).default(DEFAULT_WINDOW_DAYS);
const doc = { permission: 'kiot:ton-max-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/ton-max${path}` }, mcp: true, ai: 'read' as const });
const n = z.string().nullable();
export const phieuOut = z.object({ doc_ref: z.string(), doc_no: z.string(), version: z.number(), kind: KIND, chi_nhanh: z.string(), status: TT, status_label: z.string(), title: z.string(), note: z.string(), review_note: z.string(),
  created_by: z.string(), created_at: z.string(), approved_by: n, approved_at: n, unlinked: z.number(), pending_apply: z.number(),
  lines: z.array(z.object({ line_key: z.string(), item_id: n, sku: z.string(), name: z.string(), unit: z.string(), pack: n, ncc_sku: z.string(), note: z.string(), current_max: n, avg_per_day: n, suggested_max: n,
    cells: z.array(z.object({ chi_nhanh: z.string(), kho: z.string(), proposed_max: z.string(), final_max: n, applied: z.boolean() })) })) });

export const dinhMucBoiCanhAction = defineAction({
  id: 'kiot.stock-max.context', title: 'Bối cảnh đăng ký định mức tồn', ...doc, expose: get('/boi-canh'), input: z.object({}),
  output: z.object({ shop_name: z.string(), is_warehouse: z.boolean().describe('Người phụ trách kho tổng: không giới hạn chi nhánh'), can_approve: z.boolean(), window_days: z.number(), shops: z.array(z.object({ chi_nhanh: z.string(), kho: z.string() })) }),
  async handler(ctx) {
    const scope = ctx.branchScope, shops = [...await khoBan(ctx.data.tx as unknown as Tx, ctx.tenant.id)].map(([chi_nhanh, kho]) => ({ chi_nhanh, kho }));
    const shop_name = (await sql<{ name: string }>`SELECT name FROM tenants WHERE id = ${ctx.tenant.id}::bigint`.execute(ctx.data.tx as unknown as Tx)).rows[0]!.name;
    return { shop_name, is_warehouse: scope === null, can_approve: scope === null && ctx.can(PERM_DUYET), window_days: DEFAULT_WINDOW_DAYS, shops: shops.filter((s) => !scope || s.chi_nhanh === '' || scope.includes(s.chi_nhanh)) };
  },
});

export const dinhMucGoiYAction = defineAction({
  id: 'kiot.stock-max.suggest', title: 'Gợi ý định mức tồn theo tốc độ bán', ...doc, expose: get('/goi-y'),
  input: z.object({ chi_nhanh: Cn.optional(), q: z.string().trim().max(100).default(''), codes: z.string().max(4000).default('').describe('Mã hàng cách nhau dấu phẩy, khớp đúng mã; có thì bỏ qua q'), window_days: WINDOW }),
  output: z.object({ chi_nhanh: z.string(), kho: z.string(), window_days: z.number(), rows: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), current_max: n, on_hand: z.string(),
    total: z.string(), days_with_sales: z.number(), avg_per_day: z.string(), window_days: z.number(), suggested_max: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh);
    const kho = await khoBanCua(tx, t, cn);
    return { chi_nhanh: cn, kho, window_days: i.window_days, rows: await goiY(tx, t, kho, { window: i.window_days, q: i.q, ...(i.codes ? { codes: i.codes.split(',').map((c) => c.trim()).filter(Boolean) } : {}) }) };
  },
});

export const dinhMucBanNgayAction = defineAction({
  id: 'kiot.stock-max.speed', title: 'Bán theo ngày của một mặt hàng', ...doc, expose: get('/ban-theo-ngay'),
  input: z.object({ chi_nhanh: Cn.optional(), sku: z.string().trim().min(1).max(64), window_days: WINDOW }),
  output: z.object({ sku: z.string(), kho: z.string(), window_days: z.number(), total: z.string(), avg: z.string(), days: z.array(z.object({ date: z.string(), qty: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh);
    const kho = await khoBanCua(tx, t, cn), h = await timMotHang(tx, t, i.sku), days = await banTheoNgay(tx, t, kho, h.id, i.window_days), total = sumQty(days.map((d) => d.qty));
    return { sku: h.sku, kho, window_days: i.window_days, total, avg: avgPerDay(total, i.window_days), days };
  },
});

/** Tên người theo mã `user:<id>`; máy tự làm hoặc tài khoản đã gỡ thì giữ mã. */
const TEN = (cot: string) => sql`coalesce((SELECT u.full_name FROM users u WHERE u.tenant_id = p.tenant_id AND 'user:' || u.id::text = ${sql.ref(cot)}), ${sql.ref(cot)})`;
interface Row { doc_ref: string; doc_no: string; kind: 'existing' | 'new_item'; chi_nhanh: string; status: MaxStatus; title: string; note: string; line_count: number; unlinked: number; created_by: string; created_by_name: string; created_at: Date; updated_at: Date; approved_by: string | null; approved_by_name: string | null; approved_at: Date | null; total: number }
export const dinhMucListAction = defineAction({
  id: 'kiot.stock-max.list', title: 'Danh sách phiếu đăng ký định mức tồn', ...doc, expose: get('/phieu'),
  input: z.object({ chi_nhanh: Cn.optional(), kind: KIND.optional(), status: TT.optional(), q: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).default(1) }),
  output: z.object({ total: z.number(), page: z.number(), pages: z.number(), items: z.array(z.object({ doc_ref: z.string(), doc_no: z.string(), kind: KIND, chi_nhanh: z.string(), status: TT, status_label: z.string(), title: z.string(),
    note: z.string(), line_count: z.number(), unlinked: z.number(), created_by: z.string(), created_by_name: z.string(), created_at: z.string(), updated_at: z.string(), approved_by: n, approved_by_name: n, approved_at: n })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    if (i.chi_nhanh) assertSide(ctx.branchScope, { branch: i.chi_nhanh, kho: '' });
    // Không chọn chi nhánh: người bị giới hạn thấy các chi nhánh của mình, người còn lại thấy tất cả.
    const cn = i.chi_nhanh ? [i.chi_nhanh] : ctx.branchScope ? ['', ...ctx.branchScope] : null, p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`;
    const trang = (page: number) => sql<Row>`SELECT p.doc_ref, p.doc_no, p.kind, p.chi_nhanh, p.status, p.title, p.note, p.created_by, ${TEN('p.created_by')} AS created_by_name, p.created_at, p.updated_at, p.approved_by, ${TEN('p.approved_by')} AS approved_by_name, p.approved_at, count(*) OVER ()::int AS total,
          (SELECT count(*)::int FROM kiot_dinh_muc_dong d WHERE d.tenant_id = p.tenant_id AND d.phieu_id = p.id AND d.item_id IS NULL) AS unlinked,
          (SELECT count(*)::int FROM kiot_dinh_muc_dong d WHERE d.tenant_id = p.tenant_id AND d.phieu_id = p.id) AS line_count
        FROM kiot_dinh_muc_phieu p WHERE p.tenant_id = ${t}::bigint AND (${i.kind ?? null}::text IS NULL OR p.kind = ${i.kind ?? null}) AND (${i.status ?? null}::text IS NULL OR p.status = ${i.status ?? null})
         AND (${cn}::text[] IS NULL OR p.chi_nhanh = ANY(${cn}::text[]) OR EXISTS (SELECT 1 FROM kiot_dinh_muc_o o WHERE o.tenant_id = p.tenant_id AND o.phieu_id = p.id AND o.chi_nhanh = ANY(${cn}::text[])))
         AND (${i.q} = '' OR p.doc_no ILIKE ${p} OR p.title ILIKE ${p} OR p.note ILIKE ${p}
              OR EXISTS (SELECT 1 FROM kiot_dinh_muc_dong d WHERE d.tenant_id = p.tenant_id AND d.phieu_id = p.id AND (d.sku ILIKE ${p} OR d.name ILIKE ${p} OR d.ncc_sku ILIKE ${p})))
       ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`.execute(tx);
    const { rows } = await trang(i.page), total = rows[0]?.total ?? (i.page > 1 ? (await trang(1)).rows[0]?.total ?? 0 : 0);
    return { total, page: i.page, pages: Math.max(1, Math.ceil(total / PAGE)), items: rows.map(({ total: _t, ...r }) => ({ ...r, status_label: MAX_STATUS_LABEL[r.status], created_at: r.created_at.toISOString(), updated_at: r.updated_at.toISOString(), approved_at: r.approved_at?.toISOString() ?? null })) };
  },
});

export const dinhMucXemAction = defineAction({
  id: 'kiot.stock-max.get', title: 'Xem một phiếu đăng ký định mức tồn', ...doc, expose: get('/phieu/:doc_ref'), input: z.object({ doc_ref: Ref }),
  output: phieuOut.extend({ created_by_name: z.string(), approved_by_name: n, updated_at: z.string(), mine: z.boolean().describe('Phiếu do chính người đang xem lập') }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, p = xemPhieuDM(await loadPhieuDM(tx, ctx.tenant.id, i.doc_ref), ctx.branchScope);
    const ten = (await sql<{ created_by_name: string; approved_by_name: string | null; updated_at: Date }>`SELECT ${TEN('p.created_by')} AS created_by_name, ${TEN('p.approved_by')} AS approved_by_name, p.updated_at FROM kiot_dinh_muc_phieu p WHERE p.tenant_id = ${ctx.tenant.id}::bigint AND p.doc_ref = ${i.doc_ref}`.execute(tx)).rows[0]!;
    return { ...p, ...ten, updated_at: ten.updated_at.toISOString(), mine: p.created_by === ctx.actor.id };
  },
});
