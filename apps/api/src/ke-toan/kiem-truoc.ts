// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — kiểm trước khi gửi PV1–PV6 (ADR-0008 §5). Kế toán không kiểm Σ thanh toán (KB-TT-07) nên PV3 phải chặn ở đây. Cộng bằng bigint theo xu.
import { SCALE, toScaled } from '@open-kiot/retail-kernel';
import type { LedgerDocument } from './port.js';
import { LedgerBlockedError, type BlockCode } from './loi.js';
import { documentHash } from './so.js';

const cents = (n: number) => toScaled(String(n), SCALE.money);
const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + cents(x), 0n);

/** Khoá, số, mã dòng theo giới hạn của khuôn lõi (packages/contracts/src/documents.ts). */
const LIMITS = { docKey: 160, docNo: 64, branchCode: 32, lineKey: 64 } as const;

export interface CheckOptions {
  /** Phần tổng cố ý chưa thu / chưa trả (MappedDocument.openAmount). */
  openAmount?: string;
  /** Bản đã gửi trước đó của cùng docKey: cùng version phải cùng nội dung. */
  sent?: { version: number; hash: string };
}

/** Trượt ⇒ LedgerBlockedError, chứng từ không được gửi. */
export function assertSendable(doc: LedgerDocument, opts: CheckOptions = {}): void {
  const block = (code: BlockCode, message: string, path: string): never => { throw new LedgerBlockedError(code, message, path); };
  for (const k of ['docKey', 'docNo', 'branchCode'] as const) if (doc[k].length > LIMITS[k]) block('PV5_LENGTH', `${k} dài quá ${LIMITS[k]} ký tự`, k);
  if (doc.docType === 'cash_transfer') return assertSameContent(doc, opts.sent); // không có dòng; tổng > 0 do khuôn kiểm
  const long = doc.lines.findIndex((l) => l.lineKey.length > LIMITS.lineKey);
  if (long >= 0) block('PV5_LENGTH', `Mã dòng dài quá ${LIMITS.lineKey} ký tự`, `lines[${long}].lineKey`);

  if (doc.docType === 'transfer' || doc.docType === 'stock_adjustment') return assertSameContent(doc, opts.sent); // chỉ có số lượng, không có tiền để cộng
  if (doc.docType === 'customer_payment' || doc.docType === 'manual_journal') {
    if (sum(doc.lines.map((l) => l.amount)) !== cents(doc.totals.total)) block('PV1_LINE_SUM', 'Tổng các dòng khác tổng chứng từ', 'lines');
    return assertSameContent(doc, opts.sent);
  }
  const { beforeTax, tax, total } = doc.totals;
  const lineNet = sum(doc.lines.map((l) => l.amountBeforeTax)), lineTax = sum(doc.lines.map((l) => l.taxAmount));
  if (lineNet !== cents(beforeTax) || lineTax !== cents(tax)) block('PV1_LINE_SUM', 'Tổng các dòng khác tổng chứng từ', 'lines');
  if (cents(beforeTax) + cents(tax) !== cents(total)) block('PV2_TOTAL', 'Trước thuế + thuế khác tổng thanh toán', 'totals.total');

  const settled = sum(doc.payments.map((p) => p.amount)) + (doc.docType === 'sale' ? sum(doc.offsets.map((o) => o.amount)) : 0n) + toScaled(opts.openAmount ?? '0', SCALE.money);
  if (settled !== cents(total)) block('PV3_PAYMENT', 'Thanh toán + đối trừ + phần còn nợ khác tổng phải thu / phải trả', 'payments');

  assertSameContent(doc, opts.sent);
}

function assertSameContent(doc: LedgerDocument, sent: CheckOptions['sent']): void {
  if (!sent || sent.version !== doc.version || sent.hash === documentHash(doc)) return;
  throw new LedgerBlockedError('PV6_CONTENT_CHANGED', `Phiên bản ${doc.version} đã gửi với nội dung khác — tăng phiên bản rồi gửi`, 'version');
}
