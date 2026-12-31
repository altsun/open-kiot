// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-15 01:55 PM Johnny Chu - Chu Hoàng Anh] P3-1 — hai action bán (ADR-0001): `kiot.sale.quote` máy chủ tính tiền (chỉ đọc) và `kiot.sale.confirm` ghi MỘT giao dịch:
//   đơn + dòng + thanh toán + chuyển động kho + đầu phiếu phản chiếu + phiên bản chứng từ + sự kiện outbox. Máy khách không gửi tiền dòng / tổng.
//   Chống trùng (G08) là `idempotency: 'required'` của lõi: gửi lại cùng khoá ⇒ trả lại đúng biên nhận cũ, không ghi thêm.
//   Chiết khấu / quà cần quyền kiot:chiet-khau-sua (KB-QUYEN-01). Chính sách tồn: chặn bán âm (ADR-0009 mặc định); cài đặt theo cửa hàng là P3-1b.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { quayBranch, type Tx } from '../ban-hang/nap.js';
import { giftTaxWarnings } from '../ban-hang/bill-z.js';
import { confirmSale, dueOf, price, viewLines, viewTotals } from '../ban-hang/lap-don.js';
import { shortfallsOut } from '../ban-hang/tang-thieu.js';
import { bundlesOut, customerCode, promoIn, promoOut, quoteBundles, promoUses, viewPromo } from '../ban-hang/khuyen-mai.js';
import { redeemIn, redeemOut, viewRedeem } from '../diem/doi-diem.js';
import { saleLoyaltyOut } from '../diem/ghi-doi-diem.js';
import { paperOut } from '../voucher/giay.js';
import { shipOut } from '../ban-hang/tien-ship.js'; // L2-SHIP
import { saleVouchersOut, shopVouchersOut, vouchersIn, viewVouchers } from '../voucher/tren-don.js';
import { previewPoints } from '../diem/so-diem.js';
import { claimIntent } from '../ban-mat-mang/y-dinh.js'; // P-OFF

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
  /** Quà 0đ thu ngân đưa sang bill Z (không lên hoá đơn). Mã khai không gửi thuế thì tự vào bill Z. */
  bill_z: z.boolean().optional(),
});
// [2026-12-27 01:10 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — `promo` = lựa chọn khuyến mại của thu ngân (gửi {} để máy tự chọn); khách cần cho mã giảm giá có hạn lượt mỗi khách
export const quoteIn = z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), lines: z.array(lineIn).min(1).max(200), promo: promoIn.optional(),
  /** Phần thưởng khách đổi bằng điểm (`redeem.choices[].key`), đổi hai lần thì gửi hai lần. Mã voucher đổi điểm nhập chung ô mã giảm giá (`promo.coupons`). */
  redeem: redeemIn.optional(),
  // [2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — mã voucher của cửa hàng / của hãng khách dùng ở đơn này
  vouchers: vouchersIn.optional(),
  partner_code: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/).optional(), partner_phone: z.string().max(30).optional(), partner_name: z.string().max(200).optional(),
  /** Nguồn bán theo mã, không gửi ⇒ Gần shop; chương trình theo kênh bán xét theo nguồn này. */
  source: z.string().max(100).optional() });
const payIn = z.object({ method: z.string().max(32), amount: DEC, tendered: DEC.optional(), reference: z.string().max(120).optional(),
  /** Voucher giấy (method VOUCHER): mã loại ở kiot.voucher.paper-types và số tờ; số tiền = mệnh giá × số tờ. */
  voucher_type: z.string().max(20).optional(), voucher_count: z.number().int().min(1).max(10_000).optional() });
export const confirmIn = quoteIn.extend({
  // [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L2-NO — bán ghi nợ: Σ payments + debt = tổng; nợ hết thì payments rỗng
  payments: z.array(payIn).max(10),
  debt: DEC.optional(),
  /** Tiền ship khách trả cùng đơn (thu hộ bên giao): nằm trong `payments`, không nằm trong tổng đơn hay `expected_total`. */
  ship_collect: DEC.optional(),
  /** true: phần QR chưa thấy tiền về ⇒ đơn chờ chuyển khoản (giữ hàng, chưa ghi thu phần QR). Không gửi: thu ngân đã thấy tiền mới bấm bán. */
  qr_wait: z.boolean().optional(),
  // [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — ghi chú hoá đơn (đầu cuối bỏ khoảng trắng); nguồn bán theo mã, không gửi ⇒ Gần shop
  note: z.string().trim().max(1000).optional(),
  // [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — hoá đơn lập từ đơn online: chốt xong thì đơn online hoàn tất trong cùng giao dịch
  online_id: z.string().regex(/^\d{1,18}$/).optional(),
  /** Tổng màn hình đang hiện; lệch tổng máy chủ ⇒ PRICE_CHANGED, thu ngân báo giá lại. */
  expected_total: DEC.optional(),
});

const lineOut = z.object({
  line_key: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), qty_base: z.string(),
  unit_price_gross: z.string(), discount_gross: z.string(), tax_code: z.string(), gross: z.string(), net: z.string(), tax: z.string(), is_gift: z.boolean(),
  // [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L2-Z — có lên hoá đơn thuế không; có in ở bill Z không
  send_tax: z.boolean(), bill_z: z.boolean(),
});
const totalsOut = z.object({ before_tax: z.string(), tax: z.string(), total: z.string() });
const billOut = z.object({ quay: z.string(), lines: z.array(lineOut), totals: totalsOut, bundles: bundlesOut,
  /** Quà đang dùng mã còn gửi thuế: báo thu ngân; cửa hàng bật chặn thì không chốt được. */
  gift_tax_warnings: z.array(z.object({ sku: z.string(), name: z.string(), qty: z.string() })) });
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — điểm đơn này sẽ tích (khách chưa có mã: theo hạng thấp nhất); null = cửa hàng chưa bật tích điểm
const pointsPreview = z.object({ earn: z.number(), label: z.string(), tier: z.string(), multiplier: z.string(), details: z.array(z.object({ code: z.string(), title: z.string(), points: z.number() })) });
const quoteOut = billOut.extend({ promo: promoOut.nullable(), points: pointsPreview.nullable(), redeem: redeemOut.nullable(),
  /** Voucher cửa hàng / hãng: khách đang có, đang dùng, mã không dùng được; null = không có gì để hiện. */
  vouchers: shopVouchersOut.nullable() });
/** Phần QR của đơn: chờ tiền / đã về / đơn đã huỷ. */
const qrOut = z.object({ amount: z.string(), status: z.string(), expires_at: z.string(), paid_at: z.string().nullable(), source: z.string(), payment_ref: z.string() });
export const confirmOut = billOut.extend({
  /** Chương trình đã dùng ở từng dòng: khoản giảm, hoặc dòng quà. */
  promotions: promoUses,
  /** Quà chương trình cho mà đơn tặng ít hơn, kèm lý do (L1-LY-DO-QUA). */
  gift_shortfalls: shortfallsOut,
  /** Điểm khách đã tích từ đơn này; đơn chờ tiền QR: tích khi tiền về. */
  points_earned: z.string(),
  /** Điểm khách đã đổi, voucher đã dùng, voucher phát cho khách (đơn chờ tiền QR: phát khi tiền về). */
  loyalty: saleLoyaltyOut,
  /** Voucher cửa hàng / hãng đã dùng, voucher lần mua sau phát cho khách. */
  vouchers: saleVouchersOut,
  note: z.string(), source_code: z.string(), source_name: z.string(),
  /** Mã bill Z (mã đơn + "Z"); rỗng = không có bill Z. */
  z_code: z.string(),
  sale_id: z.string(), sale_no: z.string(), business_date: z.string(), version: z.number(),
  paid_total: z.string(), debt: z.string(), offset: z.string(), change: z.string(), payment_status: z.string(), sale_status: z.string(), accounting_status: z.string(), qr: qrOut.nullable(),
  payments: z.array(z.object({ method: z.string(), amount: z.string(), tendered: z.string().nullable(), /** Voucher giấy: tên, số tờ. */ voucher: paperOut.optional() })),
  /** Tiền ship thu hộ, ngoài tổng đơn; `payments` không gồm phần này. */ ship: shipOut.nullable(),
});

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
    const { quay, quote, promo, redeem, vouchers, young } = await price(ctx, input);
    const lines = viewLines(quote);
    const p = await previewPoints(ctx.data.tx as unknown as Tx, ctx.tenant.id, { branch: quay.chiNhanh, total: quote.totals.total, code: customerCode(input), items: quote.lines.filter((l) => !l.isGift), now: Date.now() });
    return { quay: quay.code, lines, totals: viewTotals(quote), bundles: quoteBundles(quote, promo), gift_tax_warnings: giftTaxWarnings(lines, young), promo: promo && viewPromo(promo),
      points: p && { earn: p.points, label: p.label, tier: p.tier.name, multiplier: p.multiplier, details: p.details }, redeem: redeem && viewRedeem(redeem),
      vouchers: vouchers && viewVouchers(vouchers, dueOf(quote, vouchers)) };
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
  handler: async (ctx, input) => { await claimIntent(ctx, ctx.idempotencyKey); return confirmSale(ctx, input); },
});
