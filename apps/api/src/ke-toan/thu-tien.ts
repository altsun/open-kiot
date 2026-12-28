// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — phiếu thu tiền khách (`customer_payment`): QR về sau lúc bán, và thu nợ tại quầy.
//   Đối chứng: open-ketoan@e387cf7f4:modules/pos/api/domain/qr-receipt.ts:22-44, modules/pos/api/debt.ts:137-156.
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { PAYMENT_METHODS, header, parse, type LedgerPartner, type MappedDocument } from './chung-tu.js';
import { LedgerBlockedError } from './loi.js';
import { exactNumber } from './so.js';

export interface ReceiptLedgerSource {
  kind: 'qr' | 'debt' | 'ship';
  /** Diễn giải riêng (tiền ship nêu số đơn). */
  description?: string;
  docRef: string; docNo: string; businessDate: string; version: number; sourceVersion: number; branchCode: string;
  partner?: LedgerPartner | null;
  method: string;
  amount: string;
  /** Phần chia về từng đơn; phần dư của thu nợ và cả tiền ship thành dòng không gắn đơn (vào công nợ chung của khách). */
  allocations: readonly { saleDocRef: string; amount: string }[];
  /** Mã lần thu. Phiếu thu QR dùng lại đúng mã của khoản QR trên đơn, để Kế toán không ghi tiền hai lần. */
  collectionId?: string | null;
  /** Hình thức đã được sửa sau khi thu: phần QR có thể thành hình thức khác. */
  fixed?: boolean;
}

/** Hình thức thu được phép: QR về là QR; thu nợ chỉ tiền mặt / chuyển khoản / thẻ (debt.ts:115). */
const ALLOWED = { qr: ['QR'], debt: ['TM', 'CK', 'POS'], ship: ['TM', 'CK', 'POS', 'QR'] } as const;

export function toCustomerPaymentDocument(s: ReceiptLedgerSource): MappedDocument {
  const allowed: readonly string[] = s.kind === 'qr' && s.fixed ? Object.keys(PAYMENT_METHODS) : ALLOWED[s.kind];
  if (!allowed.includes(s.method)) {
    throw new LedgerBlockedError('MAP_METHOD_UNKNOWN', `Không thu bằng "${s.method}" cho phiếu ${{ qr: 'thu QR', debt: 'thu nợ', ship: 'thu tiền ship' }[s.kind]}`, 'methodCode');
  }
  if (s.kind === 'qr' && !s.collectionId) throw new LedgerBlockedError('MAP_COLLECTION_MISSING', 'Phiếu thu QR chưa có mã khoản thu của đơn', 'collectionId');
  const total = toScaled(s.amount, SCALE.money);
  const rest = total - s.allocations.reduce((t, a) => t + toScaled(a.amount, SCALE.money), 0n);
  if (total <= 0n || rest < 0n || (s.kind === 'qr' && rest !== 0n)) throw new LedgerBlockedError('PV1_LINE_SUM', 'Phần chia về đơn khác số tiền thu', 'lines');
  const lines = [...s.allocations.map((a, i) => ({ amount: exactNumber(a.amount, `lines[${i}].amount`), invoiceDocKey: a.saleDocRef })),
    ...(rest > 0n ? [{ amount: exactNumber(fromScaled(rest, SCALE.money), 'lines') }] : [])];
  const doc = parse({ docType: 'customer_payment', ...header(s, s.docRef.slice(0, s.docRef.indexOf(':'))),
    description: s.description ?? (s.kind === 'qr' ? 'Thu tiền QR đơn bán tại quầy' : 'Thu nợ khách tại quầy'),
    methodCode: PAYMENT_METHODS[s.method], direction: 'in', ...(s.collectionId ? { collectionId: s.collectionId } : {}),
    lines: lines.map((l, i) => ({ lineKey: String(i + 1), ...l })), totals: { total: exactNumber(s.amount, 'totals.total') } });
  return { doc, openAmount: '0' };
}
