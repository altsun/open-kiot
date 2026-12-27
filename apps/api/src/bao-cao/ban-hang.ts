// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:03 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-1 — action đọc báo cáo bán hàng của một chi nhánh: theo dòng hàng, theo phiếu, thu tiền, theo danh mục, theo ngày. ADAPT open-ketoan@e387cf7f4:modules/pos/api/sales-report.ts, open-pos@104b3075:functions/class-tgs-pos-bctk-sales-service.php. Không trả giá vốn cho máy bán.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { dailyRows, expandGroups, fromScaled, groupPath, REPORT_MAX_DAYS, reportRangeProblem, SCALE, toScaled } from '@open-kiot/retail-kernel';
import { money, qty } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { assertSide } from '../chuyen-kho/nap.js';
import { fundBranch, today } from '../quy/nap.js';
import { dongBan, loCuaDong, nhomHang, phieu, theoMa, theoNgay, type Loc } from './nap.js';
import { khoanThu } from './thu-tien.js';
import { taiKhoanThu } from './tai-khoan-thu.js';

export const REPORT_PAGE = 500;
const doc = { permission: 'kiot:ban-hang-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
export const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/bao-cao/${path}` }, mcp: true, ai: 'read' as const });
export const ky = { chi_nhanh: z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional(), from: z.string().max(10).optional(), to: z.string().max(10).optional() };
export const trang = { page: z.coerce.number().int().min(1).max(10_000).default(1), page_size: z.coerce.number().int().min(1).max(REPORT_PAGE).default(REPORT_PAGE) };
const KIND = z.enum(['sale', 'return', 'all']).default('sale'), Q = z.string().trim().max(100).default(''), s = z.string(), n = z.string().nullable();
export const kyRa = { chi_nhanh: s, from: s, to: s }, trangRa = { ...kyRa, total: z.number(), page: z.number(), page_size: z.number() };
const nguoi = { created_by: s, created_by_name: s, partner_code: s, partner_name: s, partner_phone: s, methods: z.array(s), source_name: s, note: s, sale_branch: s };

const CAU = { RANGE_MISSING: 'Chọn đủ Từ ngày và Đến ngày', RANGE_INVALID: 'Đến ngày phải từ Từ ngày trở đi', RANGE_TOO_LONG: `Khoảng ngày tối đa ${REPORT_MAX_DAYS} ngày` };
export async function chiNhanh(ctx: ActionContext, chon: string | undefined): Promise<{ tx: Tx; cn: string }> {
  const tx = ctx.data.tx as unknown as Tx, cn = await fundBranch(tx, ctx.tenant.id, chon ?? (ctx.branchScope?.length === 1 ? ctx.branchScope[0] : undefined)); // người làm một chi nhánh khỏi phải chọn
  assertSide(ctx.branchScope, { branch: cn, kho: '' });
  return { tx, cn };
}
export async function mo(ctx: ActionContext, i: { chi_nhanh?: string | undefined; from?: string | undefined; to?: string | undefined }): Promise<{ tx: Tx; l: Loc; ra: { chi_nhanh: string; from: string; to: string } }> {
  const from = i.from ?? today(), to = i.to ?? from, sai = reportRangeProblem(from, to);
  if (sai) throw Errors.validation(CAU[sai.code], sai);
  const { tx, cn } = await chiNhanh(ctx, i.chi_nhanh);
  return { tx, l: { t: ctx.tenant.id, cn, from, to }, ra: { chi_nhanh: cn, from, to } };
}
const cong = (xs: readonly string[]) => fromScaled(xs.reduce((a, x) => a + toScaled(x, SCALE.qty), 0n), SCALE.qty);
const tenNhom = async (tx: Tx, t: string) => { const all = await nhomHang(tx, t), by = new Map(all.map((g) => [g.code, g])); return { all, path: (code: string) => groupPath(code, by) }; };
/** Danh sách mã nhóm người xem chọn ⇒ gồm nhóm con; bỏ trống = mọi nhóm. */
const chonNhom = (groups: string, all: Awaited<ReturnType<typeof nhomHang>>) => { const x = groups.split(',').map((g) => g.trim()).filter(Boolean); return x.length ? expandGroups(x, all) : null; };

export const baoCaoDongAction = defineAction({
  id: 'kiot.report.sales-lines', title: 'Báo cáo bán hàng, một dòng một mặt hàng của phiếu', ...doc, expose: get('dong-ban'), input: z.object({ ...ky, kind: KIND, q: Q, ...trang }),
  output: z.object({ ...trangRa, sums: z.object({ gross: s, revenue: s, discount: s, tax: s }), items: z.array(z.object({ key: s, is_return: z.boolean(), sale_id: s, doc: s, business_date: s, created_at: s, sku: s, name: s, group: s, unit: s, qty: s, base_unit: s, base_qty: s, price: s, discount: s, gross: s, revenue: s, tax: s, ...nguoi,
    lots: z.array(z.object({ lot_no: s, exp_date: n, qty: s })) })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), { tong, rows } = await dongBan(tx, l, { ...i, size: i.page_size }), nhom = await tenNhom(tx, l.t), lo = rows.length ? await loCuaDong(tx, l.t, [...new Set(rows.map((r) => r.doc_ref))]) : [];
    const loCua = new Map<string, { lot_no: string; exp_date: string | null; qty: string }[]>();
    for (const { doc_ref, line_key, ...x } of lo) loCua.set(`${doc_ref}:${line_key}`, [...(loCua.get(`${doc_ref}:${line_key}`) ?? []), { ...x, qty: qty(x.qty) }]);
    return { ...ra, total: tong.n, page: i.page, page_size: i.page_size, sums: { gross: money(tong.gross), revenue: money(tong.revenue), discount: money(tong.discount), tax: money(tong.tax) },
      items: rows.map(({ doc_ref: _d, line_key: _k, group_code, unit_qty, qty_base, ...r }) => ({ ...r, created_at: r.created_at.toISOString(), group: nhom.path(group_code), qty: qty(unit_qty), base_qty: qty(qty_base), price: money(r.price), discount: money(r.discount), gross: money(r.gross), revenue: money(r.revenue), tax: money(r.tax), lots: loCua.get(r.key) ?? [] })) };
  },
});
export const baoCaoPhieuAction = defineAction({
  id: 'kiot.report.sales-docs', title: 'Tổng hợp bán hàng, một dòng một phiếu', ...doc, expose: get('phieu-ban'), input: z.object({ ...ky, kind: KIND, q: Q, ...trang }),
  output: z.object({ ...trangRa, sums: z.object({ total: s, paid: s, debt: s }), items: z.array(z.object({ key: s, is_return: z.boolean(), sale_id: s, doc: s, business_date: s, created_at: s, total: s, paid: s, debt: s, manual_gift: z.boolean(), ...nguoi })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), { tong, rows } = await phieu(tx, l, { ...i, size: i.page_size });
    return { ...ra, total: tong.n, page: i.page, page_size: i.page_size, sums: { total: money(tong.total), paid: money(tong.paid), debt: money(tong.debt) },
      items: rows.map((r) => ({ ...r, created_at: r.created_at.toISOString(), total: money(r.total), paid: money(r.paid), debt: money(r.debt) })) };
  },
});
export const baoCaoThuAction = defineAction({
  id: 'kiot.report.collections', title: 'Báo cáo thu tiền bán hàng, một dòng một lần thu', ...doc, expose: get('thu-tien'), input: z.object({ ...ky, method: z.string().regex(/^[A-Z0-9_]{0,20}$/).default(''), ...trang }),
  output: z.object({ ...trangRa, sum: s, by_method: z.array(z.object({ method: s, amount: s })), items: z.array(z.object({ key: s, kind: z.enum(['sale', 'debt']), receipt_no: s, received_at: s, sale_id: s, sale_no: s, sale_at: n, amount: s, method: s, bank: s, partner_code: s, partner_name: s, sale_branch: s, note: s, created_by_name: s })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), { theo, rows } = await khoanThu(tx, l, { method: i.method, page: i.page, size: i.page_size }), xem = theo.filter((x) => !i.method || x.method === i.method), nganHang = await taiKhoanThu(tx, l.t, l.cn);
    return { ...ra, total: xem.reduce((a, x) => a + x.n, 0), page: i.page, page_size: i.page_size, sum: cong(xem.map((x) => money(x.amount))), by_method: theo.map((x) => ({ method: x.method, amount: money(x.amount) })),
      items: rows.map((r) => ({ ...r, amount: money(r.amount), bank: nganHang.get(r.method) ?? '', received_at: r.received_at.toISOString(), sale_at: r.sale_at?.toISOString() ?? null })) };
  },
});
const NHOM = z.string().max(4000).default('').describe('Mã nhóm hàng cách nhau dấu phẩy; chọn nhóm cha lấy cả nhóm con'), nhomRa = z.array(z.object({ code: s, name: s, parent: n }));
const cayNhom = (all: Awaited<ReturnType<typeof nhomHang>>) => all.filter((g) => g.on).map(({ on: _o, ...g }) => g);
export const baoCaoDanhMucAction = defineAction({
  id: 'kiot.report.by-category', title: 'Bán hàng theo danh mục, đã trừ hàng trả', ...doc, expose: get('theo-danh-muc'), input: z.object({ ...ky, groups: NHOM }),
  output: z.object({ ...kyRa, groups: nhomRa, sums: z.object({ qty: s, revenue: s }), items: z.array(z.object({ sku: s, name: s, group: s, qty: s, revenue: s })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), nhom = await tenNhom(tx, l.t), rows = (await theoMa(tx, l, chonNhom(i.groups, nhom.all))).map(({ group_code, ...r }) => ({ ...r, group: nhom.path(group_code), qty: qty(r.qty), revenue: money(r.revenue) }));
    return { ...ra, groups: cayNhom(nhom.all), sums: { qty: cong(rows.map((r) => r.qty)), revenue: cong(rows.map((r) => r.revenue)) }, items: rows };
  },
});
export const baoCaoNgayAction = defineAction({
  id: 'kiot.report.daily', title: 'Doanh số theo ngày, đã trừ hàng trả', ...doc, expose: get('theo-ngay'), input: z.object({ ...ky, groups: NHOM }),
  output: z.object({ ...kyRa, groups: nhomRa, sums: z.object({ qty: s, revenue: s }), items: z.array(z.object({ date: s, qty: s, revenue: s, share: s })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), all = await nhomHang(tx, l.t), rows = dailyRows((await theoNgay(tx, l, chonNhom(i.groups, all))).map((r) => ({ ...r, qty: qty(r.qty), revenue: money(r.revenue) })), l.from, l.to);
    return { ...ra, groups: cayNhom(all), sums: { qty: cong(rows.map((r) => r.qty)), revenue: cong(rows.map((r) => r.revenue)) }, items: rows };
  },
});
