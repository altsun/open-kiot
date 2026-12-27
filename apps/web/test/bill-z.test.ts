// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:00 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ — bill Z tách dòng quà, tiền bill chính không đổi; combo gom theo bộ, cộng các phần bằng tiền đơn.
import { describe, expect, it } from 'vitest';
import { billDocument, renderBill } from '../src/model/print/bill-html';
import { buildBills, type BillSource } from '../src/model/print/bill';
import type { QuotedLine } from '../src/model/sale/api';

const line = (x: Partial<QuotedLine>): QuotedLine => ({ line_key: 'a', item_id: 'i', sku: 'SUA', name: 'Sữa', unit: 'Lon', qty: '2', unit_price_gross: '100000', discount_gross: '0', tax_code: 'R08', gross: '200000', net: '185185', tax: '14815', is_gift: false, ...x });
const gift = line({ line_key: 'z', sku: 'MU', name: 'Mũ', unit: 'Cái', qty: '3', unit_price_gross: '40000', discount_gross: '120000', gross: '0', net: '0', tax: '0', is_gift: true, bill_z: true });
const don = (x: Partial<BillSource> = {}): BillSource => ({ quay: 'Q1', sale_id: 's', sale_no: 'BL-1', business_date: '2026-12-27', partner_name: 'Hoa', payment_status: 'paid', sale_status: 'completed', lines: [line({}), gift],
  totals: { before_tax: '185185', tax: '14815', total: '200000' }, paid_total: '200000', debt: '0', offset: '0', change: '0', payments: [{ method: 'TM', amount: '200000', tendered: null }], z_code: 'BL-1Z', ...x } as BillSource);
const C = { store: 'A', cashier: 'Lan' };
const of = (rows: { label: string; value: string }[]) => Object.fromEntries(rows.map((r) => [r.label, r.value]));

describe('L1-BILLZ', () => {
  it('đơn có hàng bill Z ra hai phiếu: bill chính không còn dòng quà và không tính giá quà vào giảm giá; phiếu Z không có tiền', () => {
    const [main, z, ...more] = buildBills(don(), C);
    expect(more).toEqual([]);
    expect(main!.items.map((i) => i.sku)).toEqual(['SUA']);
    expect(of(main!.summary)).toEqual({ 'Số lượng mặt hàng': '2', 'Tổng tiền hàng': '200.000', 'Thuế GTGT 8%': '14.815', 'TỔNG THANH TOÁN': '200.000' });
    expect(z).toMatchObject({ title: 'PHIẾU HÀNG TẶNG (BILL Z)', summary: [{ label: 'Số lượng mặt hàng', value: '3' }], payment: [{ label: 'Hàng tặng kèm', value: 'Không thu tiền' }] });
    expect(z!.meta.slice(0, 2)).toEqual([{ label: 'Số HĐ', value: 'BL-1Z' }, { label: 'Kèm phiếu bán', value: 'BL-1' }]);
    expect(z!.items).toMatchObject([{ sku: 'MU', qty: '3', total: '0' }]);
  });
  it('không có dòng bill Z thì một phiếu; mỗi phiếu một trang khi in', () => {
    expect(buildBills(don({ lines: [line({})], z_code: '' }), C)).toHaveLength(1);
    expect(billDocument(buildBills(don(), C)).match(/class="bill-page"/g)).toHaveLength(2);
  });
  it('combo: tên bộ, món theo giá gốc, giá lẻ và số giảm; phần dư là dòng thường; tên bộ được thoát ký tự', () => {
    const lines = [line({ qty: '3', gross: '280000', discount_gross: '20000' }), line({ line_key: 'b', sku: 'TA', name: 'Tã', qty: '1', unit_price_gross: '50000', gross: '40000', discount_gross: '10000' })];
    const g = { program_id: 'p', code: 'B', name: '<b>Bộ</b>', times: 2, parts: [{ line_key: 'a', qty: '2', gross: '200000', total: '180000' }, { line_key: 'b', qty: '1', gross: '50000', total: '40000' }] };
    const o = don({ lines, z_code: '', bundles: { groups: [g], rest: [{ line_key: 'a', qty: '1', gross: '100000', total: '100000' }] }, totals: { before_tax: '0', tax: '0', total: '320000' } });
    const [b] = buildBills(o, C);
    expect(b!.items.map((i) => [i.kind ?? (i.inBundle ? 'in' : ''), i.name, i.qty, i.price, i.discount, i.total])).toEqual([
      ['head', '<b>Bộ</b> × 2', '', '', '', ''], ['in', 'Sữa', '2', '', '', '200.000'], ['in', 'Tã', '1', '', '', '50.000'], ['note', 'Giá lẻ 250.000 - giảm 30.000', '', '', '', ''], ['', 'Sữa', '1', '100.000', '0', '100.000']]);
    expect(renderBill(b!)).toContain('&lt;b&gt;Bộ&lt;/b&gt; × 2');
    const thieu = buildBills(don({ lines: [lines[0]!], z_code: '', bundles: { groups: [g], rest: [] } }), C);
    expect(thieu[0]!.items).toMatchObject([{ sku: 'SUA', qty: '3', total: '280.000' }]); // thiếu món của bộ thì in từng dòng, không in bộ sai
    const du = { ...g, code: 'D', parts: [g.parts[0]!] }, hai = buildBills(don({ lines: [lines[0]!], z_code: '', bundles: { groups: [du, g], rest: [] } }), C);
    expect(hai[0]!.items).toMatchObject([{ sku: 'SUA', qty: '3', total: '280.000' }]); // một trong hai bộ thiếu món cũng vậy, để cộng các phần vẫn bằng tiền dòng
  });
});
