// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — gói dữ liệu máy bán lưu sẵn để bán khi mất mạng: cấu hình quầy, chương trình, hàng hoá, giá, thuế. Có phiên bản: giá trị quyết định tiền đổi thì phiên bản đổi; tồn, ca và hạn mức còn lại thì không.
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { matchSaleSource, type SaleWindow } from '@open-kiot/retail-kernel';
import { openCaOf, requireShift } from '../actions/ca.js';
import { asStockPolicy, DECIMAL_QTY_KEY, STOCK_POLICY_KEY, switchOn } from '../ban-hang/cai-dat.js';
import { assertCounterStaff, loadItemHeads, loadQuay, quayBranch, type QuayBan, type Tx } from '../ban-hang/nap.js';
import { saleSources } from '../ban-hang/nguon-ban.js';
import { decimalUnits } from '../ban-hang/so-le.js';
import { shopInfo } from '../cua-hang/thong-tin-in.js';
import { khoQua } from '../kho-qua/kho.js';
import { windowOf } from '../khung-gio/luat.js';
import { minAt } from '../khung-gio/tong-toi-thieu.js';
import { programsFor } from './chuong-trinh.js';
import { assertOfflineOn, BASE } from './cong-tac.js';
import { FUTURE_MINUTES, MAX_AGE_HOURS } from './dai-so.js';

const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 32);

/** Dấu của mọi dòng danh mục, ĐVT, mã vạch, giá, thuế ảnh hưởng tới giá bán ở kho này; tính trong CSDL để không phải nạp cả danh mục mỗi lần hỏi. */
async function catalogMark(tx: Tx, t: string, kho: string): Promise<{ mark: string; total: number }> {
  const part = (cols: ReturnType<typeof sql>, from: ReturnType<typeof sql>) => sql`(SELECT md5(coalesce(string_agg(x, '|' ORDER BY x), '')) FROM (SELECT (${cols})::text AS x FROM ${from}) y)`;
  const r = (await sql<{ m: string; n: number }>`SELECT concat_ws('.',
      ${part(sql`(id, code, name, uom)`, sql`cc_items WHERE tenant_id = ${t}::bigint AND status <> 'retired'`)},
      ${part(sql`(item_id, unit, trim_scale(ratio), is_default)`, sql`cc_item_units WHERE tenant_id = ${t}::bigint AND retired_at IS NULL`)},
      ${part(sql`(item_id, code)`, sql`cc_item_codes WHERE tenant_id = ${t}::bigint AND kind = 'barcode' AND valid_to IS NULL`)},
      ${part(sql`(item_id, ma)`, sql`kiot_ma_vach_lo WHERE tenant_id = ${t}::bigint AND dang_dung`)},
      ${part(sql`(item_id, tax_code, la_hang_chinh, gui_thue, khai_thue, noi_bo, khong_ban)`, sql`kiot_hang_ban WHERE tenant_id = ${t}::bigint`)},
      ${part(sql`(item_id, unit, kho, trim_scale(gia))`, sql`kiot_gia WHERE tenant_id = ${t}::bigint AND kho IN ('', ${kho})`)},
      ${part(sql`(item_id, unit)`, sql`kiot_dvt_so_le WHERE tenant_id = ${t}::bigint`)}) AS m,
    (SELECT count(*)::int FROM cc_items WHERE tenant_id = ${t}::bigint AND status <> 'retired') AS n`.execute(tx)).rows[0]!;
  return { mark: r.m, total: r.n };
}

async function headOf(ctx: ActionContext, quay: QuayBan, name: string, at: Date) {
  const tx = ctx.data.tx as unknown as Tx, db = tx as never, t = ctx.tenant.id;
  const ca = await openCaOf(tx, t, quay.id), qua = await khoQua(tx, t, quay);
  const hours = (await sql<SaleWindow>`SELECT open, close FROM kiot_khung_gio WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${quay.chiNhanh}`.execute(tx)).rows[0];
  const { online_left: _left, ...shop } = await shopInfo(ctx), sources = (await saleSources(tx, t)).filter((s) => s.active), first = matchSaleSource(sources, undefined);
  return {
    counter: { code: quay.code, name, branch: quay.chiNhanh, kho: quay.kho }, shop,
    shift: ca && { ca_id: ca.id, opened_at: ca.opened_at.toISOString(), opened_by_name: ca.opened_by_name }, require_shift: await requireShift(db, t),
    stock_policy: asStockPolicy(await ctx.settings.get(STOCK_POLICY_KEY)), min_total: String(await minAt(ctx, quay.chiNhanh)), sale_window: windowOf(hours),
    sources: sources.map((s) => ({ code: s.code, name: s.name, kind: s.kind, is_default: first.ok && s.code === first.source.code })),
    gift_kho: qua.rieng ? { kho: qua.kho, separate: true } : null, payment_methods: ['TM', 'CK', 'POS'],
    programs: await programsFor(tx, t, quay.chiNhanh, at), limits: { max_age_hours: MAX_AGE_HOURS, future_minutes: FUTURE_MINUTES },
  };
}

async function pageOf(tx: Tx, t: string, quay: QuayBan, giftKho: string | null, after: string, limit: number) {
  const { rows } = await sql<{ id: string; barcodes: string[]; stock: string; gift: string; noi_bo: boolean }>`
    SELECT i.id, coalesce(h.noi_bo, false) AS noi_bo, coalesce(b.qty_base, 0)::text AS stock, coalesce(g.qty_base, 0)::text AS gift,
           ARRAY(SELECT c.code FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind = 'barcode' AND c.valid_to IS NULL ORDER BY c.id)
           || ARRAY(SELECT v.ma FROM kiot_ma_vach_lo v WHERE v.tenant_id = i.tenant_id AND v.item_id = i.id AND v.dang_dung ORDER BY v.ma) AS barcodes
      FROM cc_items i LEFT JOIN kiot_hang_ban h ON h.tenant_id = i.tenant_id AND h.item_id = i.id
      LEFT JOIN kiot_stock_balance b ON b.tenant_id = i.tenant_id AND b.item_id = i.id AND b.kho = ${quay.kho}
      LEFT JOIN kiot_stock_balance g ON g.tenant_id = i.tenant_id AND g.item_id = i.id AND g.kho = ${giftKho ?? quay.kho}
     WHERE i.tenant_id = ${t}::bigint AND i.status <> 'retired' AND i.id > ${after} ORDER BY i.id LIMIT ${limit}`.execute(tx);
  const ids = rows.map((r) => r.id), heads = await loadItemHeads(tx, t, ids, quay.kho), decimal = await decimalUnits(tx, t, ids), at = new Date().toISOString();
  return rows.flatMap((r) => { const h = heads.get(r.id); return h ? [{
    item_id: r.id, sku: h.sku, name: h.name, barcodes: r.barcodes, main_unit: h.mainUnit ?? null, units: h.units.map((u) => ({ unit: u.unit, ratio: u.ratio, decimal: decimal(r.id, u.unit) })),
    shop_prices: h.shopPrices, company_prices: h.companyPrices, is_main: h.isMain, tax_code: h.taxCode, send_tax: h.sendTax, no_sale: h.noSale === true, internal: r.noi_bo,
    stock: r.stock, ...(giftKho === null ? {} : { gift_stock: r.gift }), stock_at: at,
  }] : []; });
}

const VER = z.string().regex(/^[0-9a-f]{32}$/);
const any = z.record(z.string(), z.unknown());
export const offlineBundleAction = defineAction({
  id: 'kiot.offline.bundle', title: 'Lấy gói dữ liệu để bán khi mất mạng', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), have: VER.optional(), version: VER.optional(), cursor: z.string().max(26).optional(), limit: z.coerce.number().int().min(1).max(2000).default(1000) }),
  output: z.object({ unchanged: z.boolean(), version: z.string(), server_time: z.string(), live: any.describe('Phần không làm đổi phiên bản: ca đang mở, hạn mức còn lại'), next_cursor: z.string().nullable().optional(), total_items: z.number().int().optional(), head: any.optional(), items: z.array(any).optional() }),
  expose: { http: { method: 'GET', path: `${BASE}/goi` }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, at = new Date();
    await assertOfflineOn(ctx);
    const quay = await loadQuay(tx, t, i.quay);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    const name = (await sql<{ name: string }>`SELECT name FROM kiot_quay WHERE tenant_id = ${t}::bigint AND id = ${quay.id}::bigint`.execute(tx)).rows[0]!.name;
    const head = await headOf(ctx, quay, name, at), { shift: _s, programs, ...fixed } = head, cat = await catalogMark(tx, t, quay.kho);
    const version = sha([fixed, programs.map(({ remaining: _r, ...p }) => p), cat.mark, await switchOn(tx as never, t, DECIMAL_QTY_KEY)]), base = { version, server_time: at.toISOString(), live: { shift: head.shift, remaining: Object.fromEntries(programs.flatMap((p) => (p.remaining ? [[p.program.id, p.remaining]] : []))) } };
    if (i.have === version && i.cursor === undefined) return { unchanged: true, ...base };
    if (i.cursor !== undefined && i.version !== version) throw Errors.conflict('Dữ liệu vừa đổi khi đang tải: tải lại từ đầu', { code: 'BUNDLE_CHANGED', version });
    const items = await pageOf(tx, t, quay, head.gift_kho?.kho ?? null, i.cursor ?? '', i.limit + 1), page = items.slice(0, i.limit);
    return { unchanged: false, ...base, next_cursor: items.length > i.limit ? page.at(-1)!.item_id : null, total_items: cat.total, ...(i.cursor === undefined ? { head } : {}), items: page };
  },
});
