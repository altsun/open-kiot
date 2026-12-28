// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:59 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — hàm thuần: một phiếu bán của Open Kế toán (TradeDoc, open-ketoan@e387cf7f4:modules/phieu-ban/api/store.ts:22) ⇒ dòng bản sao. ADAPT open-pos@104b3075:includes/class-tgs-pos-ketoan-orders-rest.php:148 (listed, to_order, to_line).
import { z } from 'zod';
import { divRound, fromScaled, SCALE, toScaled } from '@open-kiot/retail-kernel';

export interface LedgerLine { line_key: string; sku: string; name: string; unit: string; qty: string; unit_price: string; discount: string; gross: string; is_gift: boolean }
export interface LedgerSale {
  doc_id: string; doc_no: string; doc_date: string; branch: string; created_at: string; partner_code: string; partner_name: string;
  before_tax: string; tax: string; total: string; paid: string; payments: { method: string; amount: string }[]; lines: LedgerLine[]; channel: string; note: string;
}

const num = z.number().finite();
const DOC = z.object({
  id: z.string().regex(/^[0-9A-Za-z-]{1,64}$/), docType: z.string(), status: z.string(), docNo: z.string(), docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), branchCode: z.string().min(1).max(64), createdAt: z.string(),
  saleType: z.string().nullish(), partner: z.object({ code: z.string().nullish(), name: z.string().nullish() }).nullish(),
  lines: z.array(z.object({ lineKey: z.string(), sku: z.string(), name: z.string(), unit: z.string().nullish(), qty: num, unitPrice: num, discount: num.nullish(), amountBeforeTax: num, taxAmount: num, isGift: z.boolean().nullish() })),
  payments: z.array(z.object({ methodCode: z.string(), amount: num })).nullish(), totals: z.object({ beforeTax: num, tax: num, total: num }), saleChannelName: z.string().nullish(), note: z.string().nullish(),
});

/** Số JSON của Kế toán ⇒ chuỗi thập phân đúng thang; số có nhiều chữ số lẻ hơn được làm tròn. */
const dec = (n: number, scale: number): string => {
  const [head, frac = ''] = Math.abs(n).toFixed(scale + 4).split('.') as [string, string?];
  const v = divRound(BigInt(head + frac), 10_000n);
  return fromScaled(n < 0 ? -v : v, scale);
};
const M = (s: string) => toScaled(s, SCALE.money);
const add = (xs: readonly string[]): string => fromScaled(xs.reduce((t, x) => t + M(x), 0n), SCALE.money);
/** Số trước thuế ⇒ gồm thuế theo tỉ lệ thuế của chính dòng đó. Dòng 0đ không suy được tỉ lệ thì giữ nguyên. */
const withTax = (v: string, before: string, gross: string): string => (M(before) === 0n ? v : fromScaled(divRound(M(v) * M(gross), M(before)), SCALE.money));

const VN = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** null = không thuộc màn này (nháp, đã bỏ duyệt, bán buôn, phiếu trả); ném = khuôn không đọc được. */
export function ledgerSale(raw: unknown): LedgerSale | null {
  const d = DOC.parse(raw);
  if (d.docType !== 'sale' || d.status !== 'approved' || d.saleType === 'wholesale') return null;
  const made = new Date(d.createdAt), money = (n: number) => dec(n, SCALE.money), total = money(d.totals.total);
  const payments = (d.payments ?? []).filter((p) => p.amount > 0).map((p) => ({ method: p.methodCode, amount: money(p.amount) }));
  const got = add(payments.map((p) => p.amount));
  return {
    doc_id: d.id, doc_no: d.docNo, doc_date: d.docDate, branch: d.branchCode,
    // xếp theo ngày phiếu, giờ là giờ lập phiếu ở Kế toán: phiếu ghi lùi ngày nằm đúng ngày của nó
    created_at: new Date(`${d.docDate}T${VN.format(made)}+07:00`).toISOString(),
    partner_code: d.partner?.code ?? '', partner_name: d.partner?.name ?? '',
    before_tax: money(d.totals.beforeTax), tax: money(d.totals.tax), total, paid: M(got) > M(total) ? total : got, payments,
    lines: d.lines.map((l) => {
      const before = money(l.amountBeforeTax), gross = add([before, money(l.taxAmount)]), gift = Boolean(l.isGift);
      return { line_key: l.lineKey, sku: l.sku, name: l.name || l.sku, unit: l.unit ?? '', qty: dec(l.qty, SCALE.qty), unit_price: withTax(money(l.unitPrice), before, gross), discount: gift ? '0' : withTax(money(l.discount ?? 0), before, gross), gross: gift ? '0' : gross, is_gift: gift };
    }),
    channel: d.saleChannelName ?? '', note: d.note ?? '',
  };
}
