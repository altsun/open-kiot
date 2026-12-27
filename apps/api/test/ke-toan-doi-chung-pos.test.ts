// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — đối chứng: cùng tình huống bán, chứng từ của Kiot phải bằng chứng từ module `pos` của open-ketoan tạo ra
//   (vectors/ke-toan-pos.json là đầu ra của chính mã đó ở commit ghi trong tệp). Lệch cho phép: khoá, mã khoản thu (pos không gửi), số phiếu, câu diễn giải, nguồn; đơn giá đọc của phiếu trả.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ingestDocumentSchema } from '@bizcity/contracts';
import { priceLine, sumLines } from '@open-kiot/retail-kernel';
import { toSaleDocument, toSaleReturnDocument, type LedgerPayment, type SaleLedgerSource } from '../src/ke-toan/chung-tu.js';
import { toCustomerPaymentDocument, type ReceiptLedgerSource } from '../src/ke-toan/thu-tien.js';
import { assertSendable } from '../src/ke-toan/kiem-truoc.js';

type Doc = Record<string, unknown> & { lines: Record<string, unknown>[]; docKey: string };
const vectors = JSON.parse(readFileSync(new URL('./vectors/ke-toan-pos.json', import.meta.url), 'utf8')) as { sales: { name: string; doc: Doc; receipts: Doc[] }[]; returns: { name: string; doc: Doc }[] };

const KEYS = { 'pos:CN01:sale:0193a1b2-0000-7000-8000-000000000001': 'kiot.sale:S1', 'pos:CN01:sale:o1': 'kiot.sale:S1', 'pos:CN01:sale_return:r1': 'kiot.return:R1' };
/** Bỏ phần được phép khác; đổi khoá của pos sang khoá Kiot; ĐVT gốc gửi kèm unitQty = qty, unitRatio = 1 là cùng nghĩa với không gửi. */
function core(raw: unknown): unknown {
  let text = JSON.stringify(ingestDocumentSchema.parse(raw));
  for (const [a, b] of Object.entries(KEYS)) text = text.replaceAll(a, b);
  const { docKey: _k, docNo: _n, description: _d, sourceSystem: _s, sourceRef: _r, version: _v, collectionId: _c, ...d } = JSON.parse(text) as Doc;
  d.lines = d.lines.map((l) => {
    const { unitQty, unitRatio, ...rest } = l;
    if (d.docType === 'sale_return') delete rest.unitPrice;
    return unitRatio === undefined || (unitRatio === 1 && unitQty === l.qty) ? rest : l;
  });
  if (Array.isArray(d.payments)) d.payments = (d.payments as Record<string, unknown>[]).map(({ collectionId: _p, ...p }) => p);
  return d;
}

const l1 = priceLine({ unitPriceGross: '324000', unitQty: '2', discountGross: '64800', taxRate: '8' });
const l2 = priceLine({ unitPriceGross: '215000', unitQty: '1', taxRate: '10' });
const t = sumLines([l1, l2]);
const KH = { code: '0911222333', name: 'Khách thử', phone: '0911222333' };
const base = { docRef: 'kiot.sale:S1', docNo: 'HD26-000001', businessDate: '2026-11-09', version: 1, sourceVersion: 1, branchCode: 'CN01', ...t,
  lines: [
    { lineKey: 'l1', sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', unitQty: '2', unitRatio: '1', qtyBase: l1.qtyBase, unitPriceGross: '324000', taxCode: 'R08', net: l1.net, tax: l1.tax, isGift: false },
    { lineKey: 'l2', sku: 'TA01', name: 'Tã quần L', unit: 'Gói', unitQty: '1', unitRatio: '1', qtyBase: l2.qtyBase, unitPriceGross: '215000', taxCode: 'R10', net: l2.net, tax: l2.tax, isGift: false },
  ] };
const pay = (...p: [string, string, boolean?][]): LedgerPayment[] => p.map(([method, amount, awaiting], i) => ({ method, amount, collectionId: `kiot:S1:${i + 1}`, ...(awaiting ? { awaiting } : {}) }));
const SALES: Record<string, Pick<SaleLedgerSource, 'payments' | 'offsets' | 'partner'>> = {
  'tien-mat': { payments: pay(['TM', '798200']) },
  'chia-tm-ck': { partner: KH, payments: pay(['TM', '300000'], ['CK', '498200']) },
  'chia-tm-qr': { partner: KH, payments: pay(['TM', '300000'], ['QR', '498200', true]) },
  'tron-qr': { partner: KH, payments: pay(['QR', '798200', true]) },
  'ghi-no': { partner: KH, payments: pay(['TM', '200000'], ['CONGNO', '598200']) },
  'doi-hang': { partner: KH, payments: pay(['DOI_TRU', '291600'], ['TM', '506600']), offsets: [{ docRef: 'kiot.return:R1', amount: '291600' }] },
};

describe('đơn bán: Kiot = module pos', () => {
  for (const v of vectors.sales) {
    it(v.name, () => {
      const m = toSaleDocument({ ...base, ...SALES[v.name]! });
      expect(core(m.doc)).toEqual(core(v.doc));
      expect(() => assertSendable(m.doc, m)).not.toThrow();
    });
    if (v.receipts.length) it(`${v.name}: phiếu thu khi QR về`, () => {
      const qr = SALES[v.name]!.payments.find((p) => p.awaiting)!;
      const src: ReceiptLedgerSource = { kind: 'qr', docRef: 'kiot.receipt:S1', docNo: 'FT1', businessDate: '2026-11-09', version: 1, sourceVersion: 1, branchCode: 'CN01', partner: KH,
        method: 'QR', amount: qr.amount, collectionId: qr.collectionId!, allocations: [{ saleDocRef: 'kiot.sale:S1', amount: qr.amount }] };
      const m = toCustomerPaymentDocument(src);
      expect(m.doc).toMatchObject({ collectionId: qr.collectionId });
      expect(() => toCustomerPaymentDocument({ ...src, collectionId: null })).toThrowError(expect.objectContaining({ code: 'MAP_COLLECTION_MISSING' }));
      expect([core(m.doc)]).toEqual(v.receipts.map(core));
      expect(() => assertSendable(m.doc, m)).not.toThrow();
    });
  }
  it('không tình huống nào của module pos bị bỏ sót', () => expect(vectors.sales.map((v) => v.name).sort()).toEqual(Object.keys(SALES).sort()));
});

describe('phiếu trả: Kiot = module pos', () => {
  for (const [name, method] of [['tra-tien-mat', 'TM'], ['tra-doi-hang', 'DOI_TRU']] as const) it(name, () => {
    const m = toSaleReturnDocument({ ...base, docRef: 'kiot.return:R1', docNo: 'TH26-000001', businessDate: '2026-11-10', originalDocRef: 'kiot.sale:S1', beforeTax: '270000', tax: '21600', total: '291600',
      lines: [{ ...base.lines[0]!, unitQty: '1', qtyBase: '1', net: '270000', tax: '21600' }], payments: pay([method, '291600']) });
    expect(core(m.doc)).toEqual(core(vectors.returns.find((v) => v.name === name)!.doc));
    expect(() => assertSendable(m.doc, m)).not.toThrow();
  });
});

describe('thu nợ tại quầy (open-ketoan@e387cf7f4:modules/pos/api/debt.ts:114-156)', () => {
  const debt = (x: Partial<ReceiptLedgerSource>) => toCustomerPaymentDocument({ kind: 'debt', docRef: 'kiot.receipt:D1', docNo: 'TN-1', businessDate: '2026-11-10', version: 1, sourceVersion: 1, branchCode: 'CN01',
    partner: KH, method: 'TM', amount: '900', allocations: [{ saleDocRef: 'kiot.sale:A', amount: '200' }, { saleDocRef: 'kiot.sale:B', amount: '500' }], ...x }).doc;
  it('chia về đơn, phần dư là dòng không gắn đơn', () => {
    expect(debt({}).lines).toEqual([{ lineKey: '1', amount: 200, invoiceDocKey: 'kiot.sale:A' }, { lineKey: '2', amount: 500, invoiceDocKey: 'kiot.sale:B' }, { lineKey: '3', amount: 200 }]);
    expect(() => assertSendable(debt({}))).not.toThrow();
  });
  it('chia quá số thu, thu bằng QR / voucher ⇒ chặn', () => {
    expect(() => debt({ amount: '600' })).toThrowError(expect.objectContaining({ code: 'PV1_LINE_SUM' }));
    for (const method of ['QR', 'VOUCHER', 'CONGNO']) expect(() => debt({ method })).toThrowError(expect.objectContaining({ code: 'MAP_METHOD_UNKNOWN' }));
  });
});
