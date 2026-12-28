// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — MODEL thuần: nội dung bill bán hàng, MỘT nguồn cho xem trước, in và in lại. ADAPT open-pos@104b3075:react/src/core/receipt.ts (buildReceipt, taxRows, maskPhone).
//   Mọi số tiền lấy từ đơn máy chủ đã lưu, ở đây chỉ gộp để trình bày (bigint). Bill đưa cho khách nên luôn là tiếng Việt, không theo ngôn ngữ màn hình.
import { dateTime } from '@bizcity/web-shell/format';
import { rateOfTaxCode } from '@open-kiot/retail-kernel';
import type { OrderDetail } from '../orders/api';
import type { QuotedLine, Receipt } from '../sale/api';
import { billItems, type BillItem } from './bill-items';
import { saleT } from '../../i18n/sale';
import { voucherDay, voucherValue, withoutBrand, type PaperPaid } from '../sale/vouchers';
import { showMoney, showQty, sign, sum, sumQty } from '../sale/money';
import type { BillShop } from './shop'; // P5-TC

export interface BillRow { label: string; value: string; strong?: boolean }
export type { BillItem } from './bill-items';
export interface BillModel { store: string; shop?: BillShop; title: string; meta: BillRow[]; items: BillItem[]; summary: BillRow[]; payment: BillRow[]; footer: string[][]; /** Khối dòng thêm sau tiền (voucher của khách, số chốt ca) và chỗ ký. */ extra?: BillRow[]; sign?: string[] }
/** Đơn vừa chốt chưa đọc lại được thì thiếu giờ lập và khách; phần còn lại vẫn đủ để in. */
export type BillSource = Receipt & Partial<Pick<OrderDetail, 'created_at' | 'partner_phone'>>;
export interface BillContext { store: string; counter?: string; cashier?: string; shop?: BillShop }

const VI = { locale: 'vi' };
const vnd = (v: string) => showMoney(v, VI);
export const METHOD_VI: Record<string, string> = { TM: 'Tiền mặt', CK: 'Chuyển khoản', QR: 'Chuyển khoản QR', POS: 'Quẹt thẻ', VOUCHER: 'Voucher' };

/** Che số điện thoại khách: chỉ hiện 4 số cuối. */
export const maskPhone = (phone: string): string => {
  const p = phone.trim();
  return p.length <= 4 ? p : `${'*'.repeat(p.length - 4)}${p.slice(-4)}`;
};

/** Mỗi thuế suất có tiền thuế một dòng, tăng dần; 0% và không chịu thuế không in. Tổng các dòng = tổng thuế của đơn. */
export function taxRows(lines: readonly Pick<QuotedLine, 'tax_code' | 'tax'>[]): BillRow[] {
  const by = new Map<string, string[]>();
  for (const l of lines) by.set(l.tax_code, [...(by.get(l.tax_code) ?? []), l.tax]);
  return [...by].map(([code, taxes]) => ({ rate: rateOfTaxCode(code), tax: sum(taxes) })).filter((r) => sign(r.tax) !== 0)
    .sort((a, b) => Number(a.rate) - Number(b.rate)).map((r) => ({ label: `Thuế GTGT ${r.rate}%`, value: vnd(r.tax) }));
}

// [2026-12-28 01:54 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — tiền ship thu hộ: hai dòng riêng, rồi mỗi hình thức một dòng gồm cả phần ship (open-ketoan NT-BH-111, OpenPOS POS-RULE-140)
/** Voucher giấy mỗi loại một dòng, ghi số tờ. */
const kindOf = (p: { method: string; voucher?: PaperPaid }): string => (p.voucher ? `${p.voucher.name} × ${p.voucher.count} tờ` : p.method);
function paymentRows(o: BillSource): BillRow[] {
  const owed = sign(o.debt) > 0;
  const used = o.vouchers?.used ?? [], paid = withoutBrand(o.payments, used);
  const ship = o.ship && sign(o.ship.amount) > 0 ? o.ship : null, methods = [...new Set([...paid, ...(ship?.payments ?? [])].map(kindOf))];
  const of = (xs: readonly { method: string; amount: string; voucher?: PaperPaid }[], m: string) => xs.filter((p) => kindOf(p) === m).map((p) => p.amount);
  const cash = methods.includes('TM');
  const offset = sign(o.offset) > 0 ? [{ label: 'Đối trừ hàng trả', value: vnd(o.offset) }] : [];
  const waiting = o.sale_status === 'awaiting_payment' && o.qr ? [{ label: 'Chờ chuyển khoản QR', value: vnd(o.qr.amount) }] : [];
  if (o.payments.length === 0 && !ship && offset.length === 0 && waiting.length === 0) return [{ label: 'Chưa thanh toán', value: vnd(o.totals.total) }];
  // voucher hãng trả thay: ghi theo mã và tên đợt; phần khách đưa không gồm khoản này
  const shipRows = ship ? [{ label: 'Tiền ship thu hộ', value: vnd(ship.amount) }, { label: 'Khách trả (gồm ship)', value: vnd(sum([o.totals.total, ship.amount])), strong: true }] : [];
  const rows: BillRow[] = [...shipRows, ...offset, ...used.filter((u) => u.issuer === 'brand').map((u) => ({ label: `Voucher ${u.code} (${u.name})`, value: vnd(u.amount) })),
    ...methods.map((m) => ({ label: METHOD_VI[m] ?? m, value: vnd(sum([...of(paid, m), ...of(ship?.payments ?? [], m)])) }))];
  if (cash || methods.length > 1) rows.push({ label: 'Khách thanh toán', value: vnd(sum([...paid, ...(ship?.payments ?? []), { amount: o.change }].map((p) => p.amount))) });
  rows.push(...waiting);
  if (owed) rows.push({ label: 'Còn nợ', value: vnd(o.debt) });
  else if (cash) rows.push({ label: 'Tiền trả lại khách', value: vnd(o.change) });
  return rows;
}

/** Voucher cửa hàng đã trừ vào hàng, và mã phát cho lần mua sau (issuedVoucherLines của OpenPOS). */
const voucherRows = (o: BillSource): BillRow[] => [
  ...(o.vouchers?.used ?? []).filter((u) => u.issuer !== 'brand').map((u) => ({ label: `Voucher ${u.code} (${u.name})`, value: `−${vnd(u.amount)}` })),
  ...(o.vouchers?.issued ?? []).map((v) => ({ label: `Voucher lần mua sau ${v.name}${v.expires_on ? ` (HSD ${voucherDay(v.expires_on)})` : ''}`, value: `${v.code} · ${voucherValue(v, saleT('vi'), VI)}` })),
];

/** Bill chính: mọi dòng trừ dòng đã sang bill Z. */
export function buildBill(o: BillSource, ctx: BillContext): BillModel {
  const extra = voucherRows(o);
  const lines = o.lines.filter((l) => !l.bill_z);
  const discount = sum(lines.map((l) => l.discount_gross));
  const date = o.created_at ? dateTime(o.created_at, VI) : o.business_date.split('-').reverse().join('/');
  return {
    store: ctx.store, shop: ctx.shop,
    title: o.sale_status === 'voided' ? 'PHIẾU BÁN HÀNG (ĐÃ HUỶ)' : 'PHIẾU BÁN HÀNG',
    meta: [
      { label: 'Số HĐ', value: o.sale_no }, { label: 'Ngày', value: date },
      ...(ctx.counter ? [{ label: 'Quầy', value: ctx.counter }] : []),
      ...(ctx.cashier ? [{ label: 'Thu ngân', value: ctx.cashier }] : []),
      ...(o.partner_name ? [{ label: 'Khách hàng', value: o.partner_name! }] : []),
      ...(o.partner_phone ? [{ label: 'Số điện thoại', value: maskPhone(o.partner_phone) }] : []),
      ...(o.note?.trim() ? [{ label: 'Ghi chú', value: o.note.trim() }] : []),
    ],
    items: billItems(lines, o.bundles),
    summary: [
      { label: 'Số lượng mặt hàng', value: showQty(sumQty(lines.map((l) => l.qty)), VI) },
      { label: 'Tổng tiền hàng', value: vnd(sum(lines.flatMap((l) => [l.gross, l.discount_gross]))) },
      ...(sign(discount) > 0 ? [{ label: 'Tổng giảm giá', value: `-${vnd(discount)}` }] : []),
      ...taxRows(lines),
      { label: 'TỔNG THANH TOÁN', value: vnd(o.totals.total), strong: true },
    ],
    payment: paymentRows(o),
    ...(extra.length ? { extra } : {}),
    footer: [
      ['Giá trên đã bao gồm thuế GTGT', 'Phiếu bán hàng có giá trị xuất hóa đơn trong ngày.'],
      ['Quý khách vui lòng không đổi / trả.', 'Cảm ơn Quý khách và Hẹn gặp lại!'],
      ...(ctx.shop?.foot.length ? [ctx.shop.foot] : []),
    ],
  };
}

/** Các phiếu của một đơn, in trong cùng một lượt: bill chính, rồi phiếu hàng tặng (bill Z) khi có. */
export function buildBills(o: BillSource, ctx: BillContext): BillModel[] {
  const main = buildBill(o, ctx), z = o.lines.filter((l) => l.bill_z);
  if (!o.z_code || !z.length) return [main];
  return [main, { ...main, extra: [], title: 'PHIẾU HÀNG TẶNG (BILL Z)', meta: [{ label: 'Số HĐ', value: o.z_code }, { label: 'Kèm phiếu bán', value: o.sale_no }, ...main.meta.slice(1)],
    items: billItems(z), summary: [{ label: 'Số lượng mặt hàng', value: showQty(sumQty(z.map((l) => l.qty)), VI) }], payment: [{ label: 'Hàng tặng kèm', value: 'Không thu tiền' }] }];
}
