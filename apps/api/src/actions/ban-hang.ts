// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-15 01:55 PM Johnny Chu - Chu Hoàng Anh] P3-1 — hai action bán (ADR-0001): `kiot.sale.quote` máy chủ tính tiền (chỉ đọc) và `kiot.sale.confirm` ghi MỘT giao dịch:
//   đơn + dòng + thanh toán + chuyển động kho + đầu phiếu phản chiếu + phiên bản chứng từ + sự kiện outbox. Máy khách không gửi tiền dòng / tổng.
//   Chống trùng (G08) là `idempotency: 'required'` của lõi: gửi lại cùng khoá ⇒ trả lại đúng biên nhận cũ, không ghi thêm.
//   Chiết khấu / quà cần quyền kiot:chiet-khau-sua (KB-QUYEN-01). Chính sách tồn: chặn bán âm (ADR-0009 mặc định); cài đặt theo cửa hàng là P3-1b.
import { z } from 'zod';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { documentSpine } from '@bizcity/platform/core/document-spine';
import { quoteSale, settlePayments, stockNeeds, type Quote, type QuoteLineInput } from '@open-kiot/retail-kernel';
import { SALE_DOC_TYPE, saleDocRef } from '@open-kiot/module-ban-hang';
import { assertCounterStaff, loadItems, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { assertManualReasons, assertManualRight, buyerOf, saleRuleError } from '../ban-hang/khach-va-quyen.js';
import { collectionIds, insertSale, takeStock } from '../ban-hang/ghi.js';
// [2026-12-15 02:31 PM Johnny Chu - Chu Hoàng Anh] P3-1b — khoá cài đặt chính sách tồn
import { asStockPolicy, STOCK_POLICY_KEY } from '../ban-hang/cai-dat.js';
// [2026-12-26 11:31 PM Johnny Chu - Chu Hoàng Anh] SR-K4 — cổng một người ghi theo cửa hàng
import { cutoverAt } from '../ban-hang/cai-dat.js';
import { capabilitiesOf } from '@open-kiot/retail-kernel';
// [2026-12-27 10:02 AM Johnny Chu - Chu Hoàng Anh] POS-CA — bắt buộc mở ca
import { openCaOf, requireShift } from './ca.js';

const DEC = z.string().regex(/^\d+(\.\d+)?$/, 'Số thập phân dạng chuỗi, không âm');
const lineIn = z.object({
  line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/),
  item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/),
  unit: z.string().min(1).max(20).optional(),
  qty: DEC,
  discount_gross: DEC.optional(),
  is_gift: z.boolean().optional(),
  /** Lý do giảm tay / quà tay — bắt buộc khi xác nhận đơn (NT-BH-087). */
  manual_reason: z.string().trim().max(200).optional(),
});
const quoteIn = z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), lines: z.array(lineIn).min(1).max(200) });
const payIn = z.object({ method: z.string().max(32), amount: DEC, tendered: DEC.optional(), reference: z.string().max(120).optional() });
const confirmIn = quoteIn.extend({
  // [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L2-NO — bán ghi nợ: Σ payments + debt = tổng; nợ hết thì payments rỗng
  payments: z.array(payIn).max(10),
  debt: DEC.optional(),
  partner_phone: z.string().max(30).optional(),
  partner_code: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/).optional(),
  partner_name: z.string().max(200).optional(),
  /** Tổng màn hình đang hiện; lệch tổng máy chủ ⇒ PRICE_CHANGED, thu ngân báo giá lại. */
  expected_total: DEC.optional(),
});

const lineOut = z.object({
  line_key: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), qty_base: z.string(),
  unit_price_gross: z.string(), discount_gross: z.string(), tax_code: z.string(), gross: z.string(), net: z.string(), tax: z.string(), is_gift: z.boolean(),
});
const totalsOut = z.object({ before_tax: z.string(), tax: z.string(), total: z.string() });
const quoteOut = z.object({ quay: z.string(), lines: z.array(lineOut), totals: totalsOut });
export const confirmOut = quoteOut.extend({
  sale_id: z.string(), sale_no: z.string(), business_date: z.string(), version: z.number(),
  paid_total: z.string(), debt: z.string(), change: z.string(), payment_status: z.string(), accounting_status: z.string(),
  payments: z.array(z.object({ method: z.string(), amount: z.string(), tendered: z.string().nullable() })),
});

type In = z.infer<typeof quoteIn>;
type Ctx = ActionContext;

/** Báo giá dùng chung cho quote và confirm: luật bán sai ⇒ VALIDATION_ERROR có mã + dòng. */
async function price(ctx: Ctx, input: In): Promise<{ quay: Awaited<ReturnType<typeof loadQuay>>; quote: Quote }> {
  const tx = ctx.data.tx as unknown as Tx;
  await assertManualRight(ctx, input.lines);
  const quay = await loadQuay(tx, ctx.tenant.id, input.quay);
  // [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] SR-K3 — chỉ người được gán đứng quầy (khi quầy có danh sách)
  await assertCounterStaff(tx, ctx.tenant.id, quay.code, ctx.actor.id);
  const items = await loadItems(tx, ctx.tenant.id, input.lines.map((l) => l.item_id), quay.kho);
  const lines: QuoteLineInput[] = input.lines.map((l) => ({ lineKey: l.line_key, itemId: l.item_id, unit: l.unit, qty: l.qty, discountGross: l.discount_gross, isGift: l.is_gift }));
  try { return { quay, quote: quoteSale(lines, items) }; } catch (e) { throw saleRuleError(e); }
}

const viewLines = (q: Quote) => q.lines.map((l) => ({
  line_key: l.lineKey, item_id: l.itemId, sku: l.sku, name: l.name, unit: l.unit, qty: l.unitQty, qty_base: l.qtyBase,
  unit_price_gross: l.unitPriceGross, discount_gross: l.discountGross, tax_code: l.taxCode, gross: l.gross, net: l.net, tax: l.tax, is_gift: l.isGift,
}));
const viewTotals = (q: Quote) => ({ before_tax: q.totals.beforeTax, tax: q.totals.tax, total: q.totals.total });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export const saleQuoteAction = defineAction({
  id: 'kiot.sale.quote',
  title: 'Báo giá đơn bán (máy chủ tính tiền)',
  permission: 'kiot:ban-hang-lap',
  effect: 'read',
  idempotency: 'none',
  input: quoteIn,
  output: quoteOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ban-hang/bao-gia' }, mcp: true, ai: 'read' },
  // [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] SR-K3 — chi nhánh của quầy: lõi so với auth.branchScope, ngoài phạm vi ⇒ 403 BRANCH_OUT_OF_SCOPE
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  async handler(ctx, input) {
    const { quay, quote } = await price(ctx, input);
    return { quay: quay.code, lines: viewLines(quote), totals: viewTotals(quote) };
  },
});

export const saleConfirmAction = defineAction({
  id: 'kiot.sale.confirm',
  title: 'Xác nhận đơn bán, thu tiền',
  permission: 'kiot:ban-hang-lap',
  effect: 'write',
  idempotency: 'required',
  sideEffects: ['documents'],
  input: confirmIn,
  output: confirmOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ban-hang', status: 201 }, mcp: false, ai: 'deny' },
  // [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] SR-K3 — chi nhánh của quầy: lõi so với auth.branchScope, ngoài phạm vi ⇒ 403 BRANCH_OUT_OF_SCOPE
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (_i, o) => o.sale_id },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const { quay, quote } = await price(ctx, input);
    assertManualReasons(input.lines);
    // [2026-12-26 11:31 PM Johnny Chu - Chu Hoàng Anh] SR-K4 — cửa hàng đang để Open POS ghi (legacy / frozen / rollback) ⇒ Kiot không bán thật; shadow bán nhưng không gửi sổ
    // [2026-12-26 11:48 PM Johnny Chu - Chu Hoàng Anh] SR-K4B — đọc ở bậc quầy (quầy đặt riêng thắng, không thì cửa hàng); báo giá chỉ đọc nên chạy trước để biết quầy
    const cutover = (await cutoverAt(tx as never, ctx.tenant.id, quay.id)).state;
    const cap = capabilitiesOf(cutover);
    if (!cap.sell) {
      throw Errors.conflict(`Quầy ${quay.code} đang ở trạng thái chuyển đổi "${cutover}": Kiot chưa được bán`,
        { code: 'CUTOVER_NO_SELL', state: cutover, quay: quay.code, hint: 'Bán bằng Open POS, hoặc nhờ quản trị chuyển trạng thái ở Cài đặt › Chuyển đổi' });
    }
    // [2026-12-27 10:02 AM Johnny Chu - Chu Hoàng Anh] POS-CA — cửa hàng bật "bắt buộc mở ca" mà quầy chưa mở ca ⇒ không bán (open-ketoan POS_SHIFT_REQUIRED)
    if (await requireShift(tx as never, ctx.tenant.id) && !(await openCaOf(tx, ctx.tenant.id, quay.id))) {
      throw Errors.conflict(`Quầy ${quay.code} chưa mở ca — mở ca rồi mới bán`, { code: 'SHIFT_REQUIRED', quay: quay.code, hint: 'Mở ca ở màn Ca bán, hoặc quản lý tắt "Bắt buộc mở ca" ở Cài đặt' });
    }
    if (input.expected_total !== undefined && input.expected_total !== quote.totals.total) {
      throw Errors.conflict('Giá đã đổi so với màn hình — báo giá lại', { code: 'PRICE_CHANGED', expected: input.expected_total, total: quote.totals.total });
    }
    let pay;
    try { pay = settlePayments(quote.totals.total, input.payments, input.debt); } catch (e) { throw saleRuleError(e); }
    const buyer = await buyerOf(ctx, input);
    // [2026-12-15 02:31 PM Johnny Chu - Chu Hoàng Anh] P3-1b — chính sách tồn theo cài đặt của cửa hàng (mặc định block)
    const policy = asStockPolicy(await ctx.settings.get(STOCK_POLICY_KEY));
    await takeStock(tx, ctx.tenant.id, quay.kho, stockNeeds(quote.lines), policy);
    const businessDate = today();
    const key = ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
    const docRef = saleDocRef(key);
    const saleNo = await ctx.documents.nextNumber('HD', { date: businessDate });
    await insertSale(tx, { tenantId: ctx.tenant.id, docRef, saleNo, quay, businessDate, buyer, actor: ctx.actor.id,
      reasons: new Map(input.lines.map((l) => [l.line_key, l.manual_reason ?? ''])) },
      quote, pay, input.payments);
    await documentSpine.mirror(ctx.data.tx, ctx.tenant.id, SALE_DOC_TYPE,
      { key, status: 'confirmed', docNo: saleNo, date: businessDate, title: `Đơn bán ${saleNo}`, total: Number(quote.totals.total) }, ctx.actor.id);
    const out = {
      sale_id: docRef, sale_no: saleNo, business_date: businessDate, quay: quay.code, lines: viewLines(quote), totals: viewTotals(quote),
      paid_total: pay.paidTotal, debt: pay.debt, change: pay.change, payment_status: pay.paymentStatus, accounting_status: 'not_configured',
      payments: input.payments.map((p) => ({ method: p.method, amount: p.amount, tendered: p.tendered ?? null })),
    };
    // [2026-12-27 11:05 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — bản chứng từ lưu mang mã khoản thu (collection_id) cho bên gửi Kế toán
    const ids = collectionIds(docRef, out.payments.length);
    const version = await ctx.documents.saveVersion(docRef as never, { ...out, partner_code: buyer.code, partner_name: buyer.name, partner_phone: buyer.phone, payments: out.payments.map((p, i) => ({ ...p, collection_id: ids[i] })) });
    // [2026-12-26 11:31 PM Johnny Chu - Chu Hoàng Anh] SR-K4 — ledger: quyết định lúc xác nhận; bên gửi Kế toán chỉ gửi khi ledger = post VÀ trạng thái lúc gửi còn cho gửi sổ
    await ctx.events.emit('kiot.sale.confirmed', { doc_ref: docRef, sale_no: saleNo, version, total: quote.totals.total, business_date: businessDate,
      ledger: cap.post ? 'post' : 'hold', cutover },
      { subject: docRef, version, dedupeKey: `${docRef}@${version}` });
    return { ...out, version };
  },
});
