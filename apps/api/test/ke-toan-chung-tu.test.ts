// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — ánh xạ đơn / phiếu trả → chứng từ Kế toán, đối chiếu ví dụ vàng của open-ketoan và khuôn thật ingestDocumentSchema; PV1–PV6.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ingestDocumentSchema } from '@bizcity/contracts';
import { partialRefunds, priceLine, sumLines } from '@open-kiot/retail-kernel';
import { toSaleDocument as mapSale, toSaleReturnDocument as mapReturn, type ReturnLedgerSource, type SaleLedgerSource } from '../src/ke-toan/chung-tu.js';
import { assertSendable } from '../src/ke-toan/kiem-truoc.js';
import { documentHash, exactNumber } from '../src/ke-toan/so.js';
import type { LedgerDocument } from '../src/ke-toan/port.js';

/** Đơn thật luôn có mã khoản thu; test chỉ nêu mã khi mã là điều cần kiểm. */
const withIds = (s: SaleLedgerSource): SaleLedgerSource => ({ ...s, payments: s.payments.map((p, i) => ({ collectionId: `kiot:T:${i + 1}`, ...p })) });
const toSaleDocument = (s: SaleLedgerSource) => mapSale(withIds(s)).doc as Extract<LedgerDocument, { docType: 'sale' }>;
const toSaleReturnDocument = (s: ReturnLedgerSource) => mapReturn(s).doc as Extract<LedgerDocument, { docType: 'sale_return' }>;
const golden = (f: string) => JSON.parse(readFileSync(new URL(`../../../tests/golden/ketoan/${f}`, import.meta.url), 'utf8')) as Record<string, unknown>;
const code = (fn: () => unknown): string => { try { fn(); return 'ok'; } catch (e) { return (e as { code?: string }).code ?? String(e); } };

const SALE: SaleLedgerSource = {
  docRef: 'kiot.sale:01KDEX0000000000000000SALE', docNo: 'HD26-000001', businessDate: '2026-10-09', version: 1, sourceVersion: 1, branchCode: 'CN01',
  partner: { code: '0912345678', name: 'Nguyễn Văn A', taxCode: '0101234567', address: '12 Lê Lợi, Lào Cai' },
  lines: [
    { lineKey: '7062', sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Lon', unitQty: '1.0000', unitRatio: '1.000000', qtyBase: '1.0000', unitPriceGross: '430000.00', taxCode: 'R08', net: '398148.00', tax: '31852.00', isGift: false, sendTax: true },
    { lineKey: '7063', sku: 'QT01', name: 'Quà tặng kèm', unit: 'Cái', unitQty: '1', unitRatio: '1', qtyBase: '1', unitPriceGross: '0', taxCode: 'R08', net: '0', tax: '0', isGift: true, sendTax: true },
  ],
  payments: [{ method: 'TM', amount: '230000.00', reference: 'PT0002' }, { method: 'QR', amount: '200000.00', reference: 'FT26282123456' }],
  beforeTax: '398148.00', tax: '31852.00', total: '430000.00',
};
const RETURN: ReturnLedgerSource = {
  docRef: 'kiot.return:01KDEX00000000000000RETURN', originalDocRef: SALE.docRef, docNo: 'TH26-000001', businessDate: '2026-10-11', version: 1, sourceVersion: 1, branchCode: 'CN01',
  partner: { code: '0912345678', name: 'Nguyễn Văn A' },
  lines: [{ lineKey: '1', sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Lon', unitQty: '1', unitRatio: '1', qtyBase: '1', taxCode: 'R08', net: '398148', tax: '31852', isGift: false, sendTax: true }],
  payments: [{ method: 'TM', amount: '430000' }], beforeTax: '398148', tax: '31852', total: '430000',
};

describe('ví dụ vàng open-ketoan (số không sửa)', () => {
  it('ban-hang.json: khớp mọi trường trừ khoá, số chứng từ, nguồn, mã khoản thu và hoá đơn (Kiot chưa phát hành hoá đơn)', () => {
    const { docKey: _k, docNo: _n, invoice: _i, ...want } = ingestDocumentSchema.parse(golden('ban-hang.json')) as Record<string, unknown>;
    const { docKey, docNo, sourceSystem, sourceRef, ...got } = toSaleDocument(SALE) as Record<string, unknown>;
    const { sourceSystem: _s, ...wantRest } = want;
    const payments = (got.payments as { collectionId?: string }[]).map(({ collectionId: _c, ...p }) => p);
    expect({ ...got, payments }).toEqual(wantRest);
    expect((got.payments as { collectionId?: string }[]).map((p) => p.collectionId)).toEqual(['kiot:T:1', 'kiot:T:2']);
    expect({ docKey, docNo, sourceSystem, sourceRef }).toEqual({ docKey: SALE.docRef, docNo: SALE.docNo, sourceSystem: 'kiot',
      sourceRef: { type: 'kiot.sale', id: '01KDEX0000000000000000SALE', label: SALE.docNo, version: 1 } });
  });
  it('tra-hang-ban.json: khớp mọi trường trừ khoá, số chứng từ, nguồn', () => {
    const { docKey: _k, docNo: _n, originalDocKey: _o, sourceSystem: _s, ...want } = ingestDocumentSchema.parse(golden('tra-hang-ban.json')) as Record<string, unknown>;
    const { docKey, docNo: _n2, originalDocKey, sourceSystem: _s2, sourceRef, ...got } = toSaleReturnDocument(RETURN) as Record<string, unknown>;
    expect(got).toEqual(want);
    expect([docKey, originalDocKey, (sourceRef as { type: string }).type]).toEqual([RETURN.docRef, SALE.docRef, 'kiot.return']);
  });
  it('dòng trả hàng lỗi mang kho hàng trả lại, dòng nguyên vẹn không nêu kho; khuôn nhận chứng từ của Kế toán chấp nhận', () => {
    const l = RETURN.lines[0]!, d = toSaleReturnDocument({ ...RETURN, lines: [{ ...l, warehouseCode: 'KTL01' }] });
    expect(d.lines[0]!.warehouseCode).toBe('KTL01');
    expect(toSaleReturnDocument(RETURN).lines[0]).not.toHaveProperty('warehouseCode');
    expect(ingestDocumentSchema.parse(d)).toMatchObject({ lines: [{ warehouseCode: 'KTL01' }] });
  });
  it('cả hai chứng từ vàng qua được kiểm trước khi gửi', () => {
    expect(code(() => assertSendable(toSaleDocument(SALE)))).toBe('ok');
    expect(code(() => assertSendable(toSaleReturnDocument(RETURN)))).toBe('ok');
  });
});

describe('ánh xạ đơn bán', () => {
  it('ĐVT quy đổi: qty theo ĐVT nhỏ nhất, kèm unitQty × unitRatio; chiết khấu và đơn giá là số trước thuế', () => {
    const p = priceLine({ unitPriceGross: '108000', unitQty: '2', unitRatio: '12', discountGross: '10800', taxRate: '8' });
    const t = sumLines([p]);
    const d = toSaleDocument({ ...SALE, beforeTax: t.beforeTax, tax: t.tax, total: t.total, payments: [{ method: 'CK', amount: t.total }],
      lines: [{ ...SALE.lines[0]!, unit: 'Lốc', unitQty: '2', unitRatio: '12', qtyBase: p.qtyBase, unitPriceGross: '108000', net: p.net, tax: p.tax }] });
    expect(d.lines[0]).toMatchObject({ qty: 24, unitQty: 2, unitRatio: 12, unitPrice: 100000, discount: 10000, amountBeforeTax: 190000, taxAmount: 15200 });
  });
  it('khách lẻ không gửi partner — Kế toán tự gán đối tượng khách lẻ', () => {
    expect(toSaleDocument({ ...SALE, partner: { code: 'KHACH-LE', name: '' } })).not.toHaveProperty('partner');
  });
  it('giữ mã lần thu và giờ thu khi có', () => {
    const d = toSaleDocument({ ...SALE, payments: [{ method: 'TM', amount: '430000', collectionId: 'col-1', paidAt: '2026-10-09T08:00:00+07:00' }] });
    expect(d.payments).toEqual([{ methodCode: 'TM', amount: 430000, collectionId: 'col-1', paidAt: '2026-10-09T08:00:00+07:00' }]);
  });
  it('voucher hãng gửi đúng mã hình thức kế toán khai ở đợt phát; dòng VOUCHER khác giữ như cũ; mã khai kèm hình thức khác VOUCHER không có tác dụng', () => {
    const d = toSaleDocument({ ...SALE, payments: [{ method: 'VOUCHER', amount: '100000', reference: 'HANG1', ledgerMethod: 'VC-HANG' }, { method: 'VOUCHER', amount: '30000', ledgerMethod: null }, { method: 'TM', amount: '300000', ledgerMethod: 'VC-HANG' }] });
    expect(d.payments!.map((p) => [p.methodCode, p.amount])).toEqual([['VC-HANG', 100000], ['VOUCHER', 30000], ['TM', 300000]]);
  });
  it('ghi nợ: phần nợ không gửi như khoản thu; PV3 chỉ qua khi biết phần còn nợ', () => {
    const m = mapSale(withIds({ ...SALE, debt: '400000', payments: [{ method: 'TM', amount: '30000' }] }));
    expect(m).toMatchObject({ openAmount: '400000', doc: { payments: [{ methodCode: 'TM', amount: 30000, collectionId: 'kiot:T:1' }] } });
    expect(code(() => assertSendable(m.doc))).toBe('PV3_PAYMENT');
    expect(code(() => assertSendable(m.doc, m))).toBe('ok');
  });
  it('đổi hàng: phần đối trừ đi vào offsets, không vào payments', () => {
    const d = toSaleDocument({ ...SALE, payments: [{ method: 'TM', amount: '30000' }], offsets: [{ docRef: RETURN.docRef, amount: '400000' }] });
    expect(d.payments).toEqual([{ methodCode: 'TM', amount: 30000, collectionId: 'kiot:T:1' }]);
    expect(d).toMatchObject({ offsets: [{ docKey: RETURN.docRef, amount: 400000 }] });
    expect(code(() => assertSendable(d))).toBe('ok');
  });
  for (const [name, patch, want] of [
    ['phương thức lạ', { payments: [{ method: 'MOMO', amount: '430000' }] }, 'MAP_METHOD_UNKNOWN'],
    ['tên thuộc tính có sẵn của object', { payments: [{ method: 'constructor', amount: '430000' }] }, 'MAP_METHOD_UNKNOWN'],
    ['quầy chưa khai chi nhánh', { branchCode: ' ' }, 'MAP_BRANCH_MISSING'],
    ['DOI_TRU gửi như khoản thu', { payments: [{ method: 'DOI_TRU', amount: '430000' }] }, 'MAP_OFFSET_INVALID'],
    ['khoản thu chưa có collection_id', { payments: [{ method: 'TM', amount: '430000', collectionId: null }] }, 'MAP_COLLECTION_MISSING'],
    ['ghi nợ cho khách lẻ', { partner: null, debt: '430000', payments: [] }, 'MAP_DEBT_NO_CUSTOMER'],
    ['CONGNO không phải hình thức thu', { payments: [{ method: 'CONGNO', amount: '430000' }] }, 'MAP_METHOD_UNKNOWN'],
    ['ngày sai khuôn', { businessDate: '09/10/2026' }, 'MAP_SCHEMA'],
    ['số chứng từ quá dài', { docNo: 'X'.repeat(65) }, 'PV5_LENGTH'],
    ['số tiền mất chính xác khi thành number', { total: '9007199254740993.01' }, 'PV4_NUMBER'],
  ] as const) it(`chặn: ${name} ⇒ ${want}`, () => expect(code(() => toSaleDocument({ ...SALE, ...patch } as SaleLedgerSource))).toBe(want));
});

describe('ánh xạ phiếu trả', () => {
  it('trả hoàn toàn bằng đối trừ: không có payments, qua PV3 nhờ openAmount', () => {
    const d = toSaleReturnDocument({ ...RETURN, payments: [{ method: 'DOI_TRU', amount: '430000' }] });
    expect(d.payments).toEqual([]);
    expect(code(() => assertSendable(d))).toBe('PV3_PAYMENT');
    expect(code(() => assertSendable(d, { openAmount: '430000' }))).toBe('ok');
  });
  it('phương thức hoàn lạ ⇒ chặn', () => {
    expect(code(() => toSaleReturnDocument({ ...RETURN, payments: [{ method: 'VI_DIEM', amount: '430000' }] }))).toBe('MAP_METHOD_UNKNOWN');
  });
});

// accounting.posting-traceability@0.1.1 R02 (open-ketoan): một cửa ghi. Kiot chỉ gửi sự việc bán hàng qua cửa nạp, không tự lập bút toán.
describe('R02 một cửa ghi sổ', () => {
  const keysOf = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keysOf(x)]) : []);
  it('chứng từ Kiot là sự việc, mang khoá nguồn để lần ngược, không có tài khoản hay Nợ / Có', () => {
    for (const d of [toSaleDocument(SALE), toSaleReturnDocument(RETURN)]) {
      expect(keysOf(d).filter((k) => /account|debit|credit|entry|journal|reasonCode/i.test(k))).toEqual([]);
      expect(d.sourceRef).toMatchObject({ id: d.docKey.split(':')[1], label: d.docNo });
    }
  });
  it('khoá, phiên bản, nguồn trống ⇒ không ra khỏi Kiot', () => {
    expect(code(() => toSaleDocument({ ...SALE, docRef: '' }))).toBe('MAP_SCHEMA');
    expect(code(() => toSaleDocument({ ...SALE, version: 0 }))).toBe('MAP_SCHEMA');
  });
});

describe('PV1–PV6', () => {
  const doc = () => structuredClone(toSaleDocument(SALE));
  const broken = (f: (d: ReturnType<typeof doc>) => void, opts = {}) => { const d = doc(); f(d); return code(() => assertSendable(d, opts)); };
  it('PV1 tổng dòng lệch', () => expect(broken((d) => { d.lines[0]!.amountBeforeTax -= 1; })).toBe('PV1_LINE_SUM'));
  it('PV1 thuế và tiền hàng lệch bù nhau vẫn chặn (Kế toán kiểm riêng từng tổng)', () =>
    expect(broken((d) => { d.lines[0]!.amountBeforeTax -= 1; d.lines[0]!.taxAmount += 1; })).toBe('PV1_LINE_SUM'));
  it('PV2 trước thuế + thuế ≠ tổng', () => expect(broken((d) => { d.totals.total += 1; })).toBe('PV2_TOTAL'));
  it('PV3 thiếu thanh toán', () => expect(broken((d) => { d.payments.pop(); })).toBe('PV3_PAYMENT'));
  it('PV3 lệch 1 xu', () => expect(broken((d) => { d.payments[0]!.amount += 0.01; })).toBe('PV3_PAYMENT'));
  it('PV5 mã dòng quá 64', () => expect(broken((d) => { d.lines[1]!.lineKey = 'k'.repeat(65); })).toBe('PV5_LENGTH'));
  it('PV6 cùng version khác nội dung ⇒ chặn; cùng nội dung hoặc version mới ⇒ qua', () => {
    const sent = { version: 1, hash: documentHash(doc()) };
    expect(broken(() => {}, { sent })).toBe('ok');
    expect(broken((d) => { d.description = 'khác'; }, { sent })).toBe('PV6_CONTENT_CHANGED');
    expect(broken((d) => { d.description = 'khác'; d.version = 2; }, { sent })).toBe('ok');
  });
  it('băm không phụ thuộc thứ tự khoá', () => expect(documentHash({ a: 1, b: { c: 2, d: 3 } })).toBe(documentHash({ b: { d: 3, c: 2 }, a: 1 })));
});

describe('bất biến (chạy ngẫu nhiên có hạt giống)', () => {
  let seed = 20261227;
  const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % n; };
  it('500 đơn: máy tính tiền của Kiot → chứng từ qua khuôn thật + PV1–PV6; trả từng phần tới hết cũng qua', () => {
    for (let k = 0; k < 500; k++) {
      const lines = Array.from({ length: 1 + rnd(6) }, (_, i) => {
        const rate = ['0', '5', '8', '10', 'KCT'][rnd(5)]!, qty = String(1 + rnd(40)), ratio = ['1', '6', '12', '24'][rnd(4)]!, price = String(500 + rnd(3_000_000));
        const p = priceLine({ unitPriceGross: price, unitQty: qty, unitRatio: ratio, discountGross: String(rnd(500)), taxRate: rate });
        return { lineKey: `l${i}`, sku: `S${i}`, name: `Hàng ${i}`, unit: 'Cái', unitQty: qty, unitRatio: ratio, qtyBase: p.qtyBase, unitPriceGross: price, taxCode: p.taxCode, net: p.net, tax: p.tax, gross: p.gross, isGift: false, sendTax: true };
      });
      const t = sumLines(lines), cash = String(rnd(Number(t.total)));
      const payments = [{ method: 'TM', amount: cash }, { method: 'CK', amount: String(BigInt(t.total) - BigInt(cash)) }].filter((p) => p.amount !== '0');
      const d = toSaleDocument({ ...SALE, lines, payments, beforeTax: t.beforeTax, tax: t.tax, total: t.total });
      assertSendable(d);
      const l = lines[0]!;
      for (const part of partialRefunds(l.net, '3', ['1', '1', '1'])) {
        const r = toSaleReturnDocument({ ...RETURN, lines: [{ ...l, net: part, tax: '0' }], payments: [{ method: 'TM', amount: part }], beforeTax: part, tax: '0', total: part });
        assertSendable(r);
      }
    }
  });
  it('exactNumber: 2.000 số ngẫu nhiên đọc ngược đúng từng chữ số', () => {
    for (let k = 0; k < 2000; k++) {
      const s = `${rnd(2_000_000_000)}.${String(rnd(10_000)).padStart(4, '0')}`;
      expect(exactNumber(s, 'x', 4).toFixed(4)).toBe(s);
    }
  });
});
