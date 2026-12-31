// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:04 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — bốn action ĐỌC của màn bán (hợp đồng v0): kiot.sale.search-items, kiot.sale.list, kiot.sale.get, kiot.counter.mine.
//   Cùng cửa với báo giá: quyền, đơn vị (RLS), chi nhánh của quầy (branchOf), người đứng quầy. Tiền và số lượng là chuỗi thập phân.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { offlineOut } from '../ban-mat-mang/cho-duyet.js';
import { daysLeft, counterPriceOf } from '@open-kiot/retail-kernel';
import { paperOut } from '../voucher/giay.js';
import { assertCounterStaff, loadItemHeads, loadQuay, quayBranch, type QuayBan, type Tx } from '../ban-hang/nap.js';
import { counterForRead, countersOf, findItems, itemsById, listSales, saleTotals, money, qty, readSale, saleBranch, type ItemHit } from '../ban-hang/doc.js';
import { decimalUnits } from '../ban-hang/so-le.js';
import { confirmOut } from './ban-hang.js';

export const QUAY = z.string().regex(/^[A-Z0-9_.-]{1,20}$/);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const limit = (def: number, max: number) => z.coerce.number().int().min(1).max(max).default(def);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export const foundItem = z.object({
  item_id: z.string(), sku: z.string(), barcodes: z.array(z.string()), name: z.string(), tax_code: z.string().nullable(), qty_available: z.string(), exact: z.boolean(),
  /** Mã quy định không được bán: vẫn tìm thấy để biết, thêm vào đơn thì bị chặn. */ not_for_sale: z.boolean(),
  /** Có khi quét mã vạch dán theo lô; `qty` là tồn của lô ở kho của quầy, `days_left` âm khi đã quá hạn. */ lot: z.object({ lot_no: z.string(), exp_date: z.string().nullable(), days_left: z.number().nullable(), qty: z.string() }).optional(),
  units: z.array(z.object({ unit: z.string(), ratio: z.string(), price_gross: z.string().nullable(), /** Được bán số lẻ (L1-SO-LE); công tắc cửa hàng tắt thì luôn false. */ decimal: z.boolean() })),
});
const foundItems = z.object({ items: z.array(foundItem) });
/** Người đứng quầy hỏi hàng của quầy mình: tồn, ĐVT, giá, thuế cùng cửa với báo giá. */
export async function atCounter(ctx: ActionContext, quayCode: string, hitsOf: (tx: Tx, quay: QuayBan) => Promise<ItemHit[]>): Promise<z.infer<typeof foundItems>> {
  const tx = ctx.data.tx as unknown as Tx;
  const quay = await loadQuay(tx, ctx.tenant.id, quayCode);
  await assertCounterStaff(tx, ctx.tenant.id, quay.code, ctx.actor.id);
  const hits = await hitsOf(tx, quay);
  const items = await loadItemHeads(tx, ctx.tenant.id, hits.map((h) => h.id), quay.kho);
  const decimal = await decimalUnits(tx, ctx.tenant.id, [...items.keys()]);
  return { items: hits.flatMap((h) => {
    const i = items.get(h.id);
    return i ? [{ item_id: h.id, sku: i.sku, barcodes: h.barcodes, name: i.name, tax_code: i.taxCode, qty_available: qty(h.qty), exact: h.exact, not_for_sale: i.noSale === true, ...(h.lot ? { lot: { ...h.lot, qty: qty(h.lot.qty), days_left: daysLeft(h.lot.exp_date, today()) } } : {}),
      // L4-DVT: ĐVT bán chính đứng đầu vì máy bán chọn sẵn ĐVT đầu tiên có giá
      units: [...i.units].sort((a, b) => Number(b.unit === i.mainUnit) - Number(a.unit === i.mainUnit)).map((u) => ({ unit: u.unit, ratio: u.ratio, price_gross: counterPriceOf(i, u.unit), decimal: decimal(h.id, u.unit) })) }] : [];
  }) };
}

export const saleSearchItemsAction = defineAction({
  id: 'kiot.sale.search-items', title: 'Tìm hàng để bán tại quầy',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, q: z.string().trim().max(100).default(''), limit: limit(20, 50) }),
  output: foundItems,
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/hang' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  handler: (ctx, input) => atCounter(ctx, input.quay, (tx, { kho }) => findItems(tx, ctx.tenant.id, kho, input.q, input.limit)),
});

// [2026-12-27 05:18 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — số mới nhất của các mặt hàng trong giỏ, hỏi một lần trước khi mở hộp trả tiền (open-pos features/checkout/verifyCart.ts). Thiếu mã nào là mã đó đã ngừng bán.
export const saleItemsNowAction = defineAction({
  id: 'kiot.sale.items-now', title: 'Tồn, giá, thuế mới nhất của hàng trong giỏ',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, ids: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}(,[0-9A-HJKMNP-TV-Z]{26}){0,99}$/, 'Tối đa 100 mã, cách nhau dấu phẩy') }),
  output: foundItems,
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/hang-moi' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  handler: (ctx, input) => atCounter(ctx, input.quay, (tx, { kho }) => itemsById(tx, ctx.tenant.id, kho, input.ids.split(','))),
});

export const saleListAction = defineAction({
  id: 'kiot.sale.list', title: 'Danh sách đơn bán của quầy',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, from: DAY.optional(), to: DAY.optional(), q: z.string().trim().max(100).default(''), limit: limit(50, 200),
    status: z.enum(['completed', 'awaiting_payment', 'cancelled']).optional(), // Hoàn tất / Chờ QR / Đã huỷ (open-pos orders/status.ts:3)
    source: z.string().regex(/^[A-Z0-9_]{1,32}$/).optional(), // L2-NB — lọc theo nguồn bán
    printed: z.enum(['yes', 'no']).optional(), // L2-DON-VIEC — đã in bill chưa
    cursor: z.string().regex(/^\d{1,18}$/, 'Con trỏ không hợp lệ').optional() }),
  output: z.object({ items: z.array(z.object({ sale_id: z.string(), sale_no: z.string(), /** Số trên phiếu khách cầm; khác sale_no khi bán lúc mất mạng. */ printed_no: z.string(), business_date: z.string(), quay: z.string(), partner_name: z.string(),
    total: z.string(), payment_status: z.string(), sale_status: z.string(), accounting_status: z.string(),
    // [2026-12-27 12:17 PM Johnny Chu - Chu Hoàng Anh] L2-DS — đơn đã huỷ: paid_total và debt là 0; items = tổng số lượng theo đơn vị bán, gồm hàng tặng; qr_waiting = phần QR chưa về
    partner_phone: z.string(), payments: z.array(z.object({ method: z.string(), amount: z.string() })), paid_total: z.string(), debt: z.string(), debt_collected: z.string(), debt_remaining: z.string(), offset: z.string(), qr_waiting: z.string(),
    items: z.string(), created_at: z.string(), created_by_name: z.string(), note: z.string(), source_code: z.string(), source_name: z.string(), z_code: z.string(), /** Số lần đã in bill. */ print_count: z.number() })), next_cursor: z.string().nullable(),
    /** Theo cả bộ lọc, không theo trang; `sum_total` chỉ cộng đơn hoàn tất. */
    total: z.number(), sum_total: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const to = input.to ?? today(), from = input.from ?? to; // không nói ngày ⇒ hôm nay
    if (from > to) throw Errors.validation('Ngày bắt đầu sau ngày kết thúc', { code: 'RANGE_INVALID' });
    const quay = await counterForRead(tx, ctx.tenant.id, input.quay, ctx.actor.id);
    const filter = { from, to, q: input.q, status: input.status, source: input.source, printed: input.printed };
    const rows = await listSales(tx, ctx.tenant.id, quay.id, { ...filter, cursor: input.cursor, limit: input.limit });
    const page = rows.slice(0, input.limit);
    return { items: page.map(({ id: _id, ...r }) => ({ ...r, quay: quay.code, total: money(r.total), payments: r.payments.map((p) => ({ method: p.method, amount: money(p.amount) })),
      paid_total: money(r.paid_total), debt: money(r.debt), debt_collected: money(r.debt_collected), debt_remaining: money(r.debt_remaining), offset: money(r.offset), qr_waiting: money(r.qr_waiting), items: qty(r.items), created_at: r.created_at.toISOString() })),
      next_cursor: rows.length > input.limit ? page[page.length - 1]!.id : null, ...(await saleTotals(tx, ctx.tenant.id, quay.id, filter)) };
  },
});

// [2026-12-27 12:03 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — tách saleOut: huỷ / nhận tiền trả cùng hình với xem đơn, thêm lý do huỷ
const methodAmount = z.object({ method: z.string(), amount: z.string() });
export const saleOut = confirmOut.extend({ partner_code: z.string(), partner_name: z.string(), partner_phone: z.string(), exchange_return_no: z.string().nullable(), created_by: z.string(), created_by_name: z.string(), created_at: z.string(),
  /** Bản chương trình khuyến mại đã dùng để tính đơn. */ policy_refs: z.array(z.object({ key: z.string(), version: z.number(), hash: z.string() })),
  /** Đơn lập lúc mất mạng (P-OFF); trống = đơn có mạng. */ offline: offlineOut.nullable(), void_reason: z.string(), /** Tổng tiền các phiếu trả hàng của đơn. */ returned_total: z.string(),
  // [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L2-HTT — từng khoản thu theo hình thức đang có hiệu lực; origin_id là mã để sửa hình thức (kiot.payment.fix-method)
  payments: z.array(z.object({ method: z.string(), amount: z.string(), tendered: z.string().nullable(), collection_id: z.string(), origin_id: z.string(), voucher: paperOut.optional() })),
  payment_edits: z.array(z.object({ origin_id: z.string(), before: z.array(methodAmount), after: z.array(methodAmount), reason: z.string(), created_by_name: z.string(), created_at: z.string() })),
  /** Đã thu nợ, còn nợ và từng lần thu (L2-TNO); `debt` là phần nợ lúc bán. */
  debt_collected: z.string(), debt_remaining: z.string(), collections: z.array(z.object({ receipt_no: z.string(), origin_id: z.string(), method: z.string(), amount: z.string(), reference: z.string(), note: z.string(), quay: z.string(), created_by_name: z.string(), created_at: z.string() })), moves: z.array(z.object({ line_key: z.string(), item_id: z.string(), kho: z.string(), qty_base: z.string() })) });

export const saleGetAction = defineAction({
  id: 'kiot.sale.get', title: 'Xem một đơn bán',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sale_id: z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/) }),
  output: saleOut,
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/:sale_id' }, mcp: true, ai: 'read' },
  branchOf: (ctx, input) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.sale_id),
  handler: (ctx, input) => readSale(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.sale_id, ctx.actor.id),
});

export const counterMineAction = defineAction({
  id: 'kiot.counter.mine', title: 'Quầy tôi được đứng',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(z.object({ code: z.string(), name: z.string(), kho: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/quay-cua-toi' }, mcp: true, ai: 'read' },
  handler: async (ctx) => ({ items: await countersOf(ctx.data.tx as unknown as Tx, ctx.tenant.id, ctx.actor.id, ctx.branchScope) }),
});
