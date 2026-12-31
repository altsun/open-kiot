// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — ánh xạ thuần đơn bán / phiếu trả của Kiot → chứng từ `sale` / `sale_return` của Open Kế toán (ADR-0008 §3–4). Không SQL, không HTTP.
//   Đối chứng là module `pos` của Kế toán (open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts, returns.ts, qr-receipt.ts, debt.ts): cùng nghiệp vụ ⇒ cùng
//   chứng từ. Ghi nợ và QR chưa có tiền KHÔNG nằm trong payments (công nợ 131 còn mở); tiền về / thu nợ là phiếu `customer_payment` riêng.
//   Tiền từng dòng lấy đúng số đã lưu (ADR-0011), không tính lại. Phương thức lạ, thiếu chi nhánh, đối trừ không rõ ⇒ chặn.
import { ingestDocumentSchema } from '@bizcity/contracts';
import { SCALE, divRound, fromScaled, priceLine, rateOfTaxCode, toScaled } from '@open-kiot/retail-kernel';
import type { LedgerDocument } from './port.js';
import { LedgerBlockedError } from './loi.js';
import type { RetailContext } from './ngu-canh.js';
import { exactNumber } from './so.js';

/** Khách lẻ mặc định của Kiot; Kế toán tự gán đối tượng khách lẻ khi chứng từ không có `partner`. */
export const RETAIL_PARTNER_CODE = 'KHACH-LE';
/** Đối trừ đổi hàng: đi vào `offsets` của đơn mới, không bao giờ là khoản thu / chi. */
export const OFFSET_METHOD = 'DOI_TRU';
/** Phương thức Kiot được phép gửi → mã phương thức ở Kế toán. */
export const PAYMENT_METHODS: Readonly<Record<string, string>> = { TM: 'TM', CK: 'CK', QR: 'QR', POS: 'POS', VOUCHER: 'VOUCHER' };

export interface LedgerPayment { method: string; amount: string; reference?: string | null;
  /** [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — dòng voucher hãng: mã hình thức kế toán khai ở đợt phát, chụp lúc bán; Kế toán ghi đúng mã này (open-ketoan modules/pos/api/domain/order.ts:347). Dòng khác không có. */
  ledgerMethod?: string | null; paidAt?: string | null; /** Mã khoản thu đã lưu (kiot_sale_payment.collection_id, migration 0209); bắt buộc với đơn bán, không tự sinh ở đây. */
  collectionId?: string | null;
  /** Lúc bán chưa có tiền (QR chờ xác nhận): không vào phiếu bán, thu bằng `customer_payment` khi tiền về. Giá trị cố định theo lúc bán. */
  awaiting?: boolean }
export interface LedgerPartner { code: string; name: string; taxCode?: string; address?: string; phone?: string }

/** Chứng từ + phần tổng tiền cố ý chưa có trong payments / offsets (nợ, QR chờ tiền, đối trừ của phiếu trả) để PV3 kiểm đủ. */
export interface MappedDocument { doc: LedgerDocument; openAmount: string }

interface LedgerLineBase {
  lineKey: string; sku: string; name: string; unit: string;
  unitQty: string; unitRatio: string; qtyBase: string;
  taxCode: string; net: string; tax: string; isGift: boolean;
  /** false = dòng không lên hoá đơn thuế (mặt hàng không gửi thuế hoặc dòng ở bill Z). */
  sendTax: boolean;
  // [2026-12-28 12:53 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — như module pos (open-ketoan@e387cf7f4:modules/pos/api/domain/returns.ts:441,487): hàng nguyên vẹn không ghi kho, Kế toán dùng kho mặc định của chi nhánh
  /** Kho phải nêu ở dòng: kho quà của chi nhánh (L4-KHO-QUA), kho nhận hàng lỗi khi trả; trống = Kế toán tự lấy kho bán của chi nhánh. */
  warehouseCode?: string | undefined;
}
export interface SaleLedgerLine extends LedgerLineBase { unitPriceGross: string }

export interface LedgerSourceBase {
  docRef: string; docNo: string; businessDate: string;
  /** Phiên bản gửi sang Kế toán (tăng khi nội dung gửi đổi). */
  version: number;
  /** Phiên bản chứng từ ở Kiot, chỉ để truy vết. */
  sourceVersion: number;
  /** Mã chi nhánh ở danh mục Kế toán (kiot_quay.chi_nhanh). */
  branchCode: string;
  partner?: LedgerPartner | null;
  beforeTax: string; tax: string; total: string;
  // [2026-12-31 05:22 PM Johnny Chu - Chu Hoàng Anh] KT-NGUON
  /** Quầy, ca, thu ngân, kênh: chỉ để đối chiếu, vào `extra.retail`. */
  retail?: RetailContext;
}
export interface SaleLedgerSource extends LedgerSourceBase {
  lines: readonly SaleLedgerLine[];
  payments: readonly LedgerPayment[];
  // [2026-12-27 11:53 AM Johnny Chu - Chu Hoàng Anh] P4-2 — theo cột kiot_sale.debt_total (0210): nợ là số riêng, không còn hình thức thu CONGNO
  /** Phần khách còn nợ lúc bán: không gửi như khoản thu, để công nợ mở trên phiếu bán (pos/api/domain/order.ts:142-143, 395). */
  debt?: string;
  /** Đối trừ phiếu trả (đổi hàng): kiot_sale.offset_total + phiếu trả (0211). Không phải hình thức thu. */
  offsets?: readonly { docRef: string; amount: string }[];
}
export interface ReturnLedgerSource extends LedgerSourceBase {
  originalDocRef: string;
  lines: readonly LedgerLineBase[];
  /** Tiền trả khách thật; khoản DOI_TRU không gửi (nằm ở offsets của đơn mới). */
  payments: readonly LedgerPayment[];
}

// [2026-12-27 02:55 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — dòng không lên hoá đơn, như module pos (open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:515-526, 579-612): mã dòng vào `extra.zLines`
//   (sổ kho ghi không hoá đơn), dòng có thu tiền thì cả thuế vào doanh thu, không 33311. Phiếu trả làm cùng cách để đảo đúng phần đã ghi; pos chưa làm ở phiếu trả (returns.ts:478-482).
const offInvoice = <L extends LedgerLineBase>(l: L): L => (l.sendTax ? l : { ...l, net: fromScaled(toScaled(l.net, SCALE.money) + toScaled(l.tax, SCALE.money), SCALE.money), tax: '0' });
function foldTax<S extends LedgerSourceBase & { lines: readonly LedgerLineBase[] }>(s: S): S {
  const folded = s.lines.reduce((t, l) => (l.sendTax ? t : t + toScaled(l.tax, SCALE.money)), 0n);
  return { ...s, lines: s.lines.map(offInvoice), beforeTax: fromScaled(toScaled(s.beforeTax, SCALE.money) + folded, SCALE.money), tax: fromScaled(toScaled(s.tax, SCALE.money) - folded, SCALE.money) };
}
const extraOf = (s: LedgerSourceBase & { lines: readonly LedgerLineBase[] }) => {
  const z = s.lines.filter((l) => !l.sendTax).map((l) => l.lineKey);
  const extra = { ...(z.length ? { zLines: z } : {}), ...(s.retail ? { retail: s.retail } : {}) };
  return Object.keys(extra).length ? { extra } : {};
};

const isOpen = (p: LedgerPayment) => p.method === OFFSET_METHOD || p.awaiting === true;
const total = (ps: readonly { amount: string }[]) => ps.reduce((t, p) => t + toScaled(p.amount, SCALE.money), 0n);
const mapPayments = (payments: readonly LedgerPayment[]) => payments.flatMap((p, i) => {
  if (isOpen(p)) return [];
  const methodCode = (p.method === 'VOUCHER' && p.ledgerMethod) || (Object.hasOwn(PAYMENT_METHODS, p.method) ? PAYMENT_METHODS[p.method] : undefined);
  if (!methodCode) throw new LedgerBlockedError('MAP_METHOD_UNKNOWN', `Phương thức thanh toán "${p.method}" chưa có ánh xạ sang Kế toán`, `payments[${i}].methodCode`);
  return [{ methodCode, amount: exactNumber(p.amount, `payments[${i}].amount`), ...(p.reference ? { reference: p.reference } : {}),
    ...(p.paidAt ? { paidAt: p.paidAt } : {}), ...(p.collectionId ? { collectionId: p.collectionId } : {}) }];
});

function mapLine(l: LedgerLineBase, i: number) {
  const at = (f: string) => `lines[${i}].${f}`;
  const plainUnit = toScaled(l.unitRatio, SCALE.ratio) === 10n ** BigInt(SCALE.ratio);
  return { lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: exactNumber(l.qtyBase, at('qty'), SCALE.qty),
    ...(plainUnit ? {} : { unitQty: exactNumber(l.unitQty, at('unitQty'), SCALE.qty), unitRatio: exactNumber(l.unitRatio, at('unitRatio'), SCALE.ratio) }),
    amountBeforeTax: exactNumber(l.net, at('amountBeforeTax')), taxCode: l.taxCode, taxAmount: exactNumber(l.tax, at('taxAmount')), ...(l.isGift || (!l.sendTax && toScaled(l.net, SCALE.money) === 0n) ? { isGift: true } : {}), ...(l.warehouseCode ? { warehouseCode: l.warehouseCode } : {}) };
}

/** Đơn giá và chiết khấu trước thuế, chỉ để đọc: đơn giá × SL − chiết khấu ≈ amountBeforeTax (cách module pos của Kế toán gửi). */
function displayPrice(l: SaleLedgerLine, i: number) {
  if (l.isGift) return {};
  const full = toScaled(priceLine({ unitPriceGross: l.unitPriceGross, unitQty: l.unitQty, unitRatio: l.unitRatio, taxRate: l.sendTax ? rateOfTaxCode(l.taxCode) : '0' }).net, SCALE.money);
  const unitPrice = divRound(full * 10n ** BigInt(SCALE.qty), toScaled(l.unitQty, SCALE.qty) * 10n ** BigInt(SCALE.money));
  return { unitPrice: exactNumber(unitPrice.toString(), `lines[${i}].unitPrice`),
    discount: exactNumber(fromScaled(full - toScaled(l.net, SCALE.money), SCALE.money), `lines[${i}].discount`) };
}

export function header(s: Omit<LedgerSourceBase, 'beforeTax' | 'tax' | 'total'>, type: string) {
  if (!s.branchCode.trim()) throw new LedgerBlockedError('MAP_BRANCH_MISSING', 'Quầy chưa khai chi nhánh Kế toán', 'branchCode');
  return { docKey: s.docRef, version: s.version, branchCode: s.branchCode, docNo: s.docNo, docDate: s.businessDate, sourceSystem: 'kiot',
    sourceRef: { type, id: s.docRef.slice(s.docRef.indexOf(':') + 1), label: s.docNo, version: s.sourceVersion },
    ...(s.partner && s.partner.code !== RETAIL_PARTNER_CODE ? { partner: s.partner } : {}) };
}
const totals = (s: LedgerSourceBase) => ({ beforeTax: exactNumber(s.beforeTax, 'totals.beforeTax'), tax: exactNumber(s.tax, 'totals.tax'), total: exactNumber(s.total, 'totals.total') });

export function parse(doc: unknown): LedgerDocument {
  const r = ingestDocumentSchema.safeParse(doc);
  if (r.success) return r.data as LedgerDocument;
  const issue = r.error.issues[0];
  const path = issue?.path.join('.') ?? '';
  throw new LedgerBlockedError(issue?.code === 'too_big' ? 'PV5_LENGTH' : 'MAP_SCHEMA', `Chứng từ không đúng khuôn Kế toán: ${path} ${issue?.message ?? ''}`.trim(), path);
}

export function toSaleDocument(src: SaleLedgerSource): MappedDocument {
  const s = foldTax(src);
  const offsets = (s.offsets ?? []).map((o, i) => ({ docKey: o.docRef, amount: exactNumber(o.amount, `offsets[${i}].amount`) }));
  if (s.payments.some((p) => p.method === OFFSET_METHOD)) throw new LedgerBlockedError('MAP_OFFSET_INVALID', 'Đối trừ phải nêu phiếu trả, không phải là khoản thu', 'offsets');
  // cùng luật POS_DEBT_NEED_CUSTOMER của module pos: không ghi nợ cho khách lẻ
  const debt = toScaled(s.debt ?? '0', SCALE.money);
  if (debt > 0n && (!s.partner?.name.trim() || s.partner.code === RETAIL_PARTNER_CODE)) {
    throw new LedgerBlockedError('MAP_DEBT_NO_CUSTOMER', 'Đơn ghi nợ phải có khách (mã và tên)', 'partner');
  }
  const noId = s.payments.findIndex((p) => !p.collectionId);
  if (noId >= 0) throw new LedgerBlockedError('MAP_COLLECTION_MISSING', 'Khoản thu chưa có mã (collection_id)', `payments[${noId}].collectionId`);
  const doc = parse({ docType: 'sale', ...header(s, 'kiot.sale'), totals: totals(s), description: 'Bán hàng tại quầy',
    lines: s.lines.map((l, i) => ({ ...mapLine(l, i), ...displayPrice(l, i) })), payments: mapPayments(s.payments), ...(offsets.length ? { offsets } : {}), ...extraOf(s) });
  return { doc, openAmount: fromScaled(debt + total(s.payments.filter((p) => isOpen(p))), SCALE.money) };
}

export function toSaleReturnDocument(src: ReturnLedgerSource): MappedDocument {
  const s = foldTax(src);
  const doc = parse({ docType: 'sale_return', ...header(s, 'kiot.return'), totals: totals(s), originalDocKey: s.originalDocRef, lines: s.lines.map(mapLine), payments: mapPayments(s.payments), ...extraOf(s) });
  return { doc, openAmount: fromScaled(total(s.payments.filter(isOpen)), SCALE.money) };
}
