// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:56 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — nội dung bill: tiền lấy đúng số đơn đã lưu, thuế gộp theo thuế suất, ghi nợ không in tiền thối, che số điện thoại, khổ giấy; tải danh sách đơn theo con trỏ.
import { describe, expect, it } from 'vitest';
import { settlePayments } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../src/model/http';
import { MAX_PAGES, ordersApi } from '../src/model/orders/api';
import { buildBill, maskPhone, taxRows, type BillRow, type BillSource } from '../src/model/print/bill';
import { billDocument, pageCss, renderBill } from '../src/model/print/bill-html';
import { isOrdersHash, orderHash, orderOf } from '../src/model/route';
import type { QuotedLine } from '../src/model/sale/api';

const line = (x: Partial<QuotedLine>): QuotedLine => ({ line_key: 'a', item_id: 'i', sku: 'SUA900', name: 'Sữa bột 900g', unit: 'Lon', qty: '2', unit_price_gross: '430000', discount_gross: '60000',
  tax_code: 'R08', gross: '800000', net: '740741', tax: '59259', is_gift: false, ...x });
const don = (x: Partial<BillSource> = {}): BillSource => ({ quay: 'Q1', sale_id: 'kiot.sale:1', sale_no: 'BL-1', business_date: '2026-12-27', created_at: '2026-12-27T04:05:06Z', partner_name: '', payment_status: 'paid', accounting_status: '',
  lines: [line({}), line({ line_key: 'b', sku: 'TAM40', name: 'Tã dán', unit: 'Gói', qty: '1', unit_price_gross: '215000', discount_gross: '0', tax_code: 'R10', gross: '215000', net: '195455', tax: '19545' })],
  totals: { before_tax: '936196', tax: '78804', total: '1015000' }, paid_total: '1015000', debt: '0', offset: '0', change: '5000', payments: [{ method: 'TM', amount: '1015000', tendered: '1020000' }], ...x });
const of = (rows: BillRow[]) => Object.fromEntries(rows.map((r) => [r.label, r.value]));
const C = { store: 'Cửa hàng A', cashier: 'Lan' };

describe('L1-BILL nội dung bill', () => {
  it('tiền trên bill là số của đơn đã lưu: hàng, giảm, tổng, khách đưa, trả lại', () => {
    const b = buildBill(don(), C);
    expect(of(b.summary)).toEqual({ 'Số lượng mặt hàng': '3', 'Tổng tiền hàng': '1.075.000', 'Tổng giảm giá': '-60.000', 'Thuế GTGT 8%': '59.259', 'Thuế GTGT 10%': '19.545', 'TỔNG THANH TOÁN': '1.015.000' });
    expect(of(b.payment)).toEqual({ 'Tiền mặt': '1.015.000', 'Khách thanh toán': '1.020.000', 'Tiền trả lại khách': '5.000' });
    expect(b.items[0]).toMatchObject({ qty: '2', price: '430.000', discount: '60.000', total: '800.000' });
  });
  it('thuế gộp theo thuế suất tăng dần, cộng bằng tổng thuế của đơn; 0% và không chịu thuế không in', () => {
    const rows = taxRows([{ tax_code: 'R10', tax: '100' }, { tax_code: 'R08', tax: '7' }, { tax_code: 'KCT', tax: '0' }, { tax_code: 'R00', tax: '0' }, { tax_code: 'R10', tax: '23' }]);
    expect(rows).toEqual([{ label: 'Thuế GTGT 8%', value: '7' }, { label: 'Thuế GTGT 10%', value: '123' }]);
  });
  it('ghi nợ: in phần đã trả và còn nợ, không in tiền trả lại; nợ cả đơn in chưa thanh toán', () => {
    const s = settlePayments('1015000', [{ method: 'TM', amount: '15000' }], '1000000');
    const part = of(buildBill(don({ paid_total: s.paidTotal, debt: s.debt, change: s.change, payments: [{ method: 'TM', amount: '15000', tendered: null }] }), C).payment);
    expect(part).toEqual({ 'Tiền mặt': '15.000', 'Khách thanh toán': '15.000', 'Còn nợ': '1.000.000' });
    expect(of(buildBill(don({ payments: [], debt: '1015000', change: '0' }), C).payment)).toEqual({ 'Chưa thanh toán': '1.015.000' });
  });
  // [2026-12-28 01:55 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP
  it('tiền ship thu hộ: hai dòng riêng, mỗi hình thức gồm cả phần ship, tổng đơn giữ nguyên', () => {
    const ship = { amount: '30000', payments: [{ method: 'TM', amount: '30000' }] };
    const b = buildBill(don({ ship, change: '20000', payments: [{ method: 'TM', amount: '1015000', tendered: '1035000' }] }), C);
    expect([of(b.summary)['TỔNG THANH TOÁN'], b.payment.map((r) => [r.label, r.value])]).toEqual(['1.015.000', [['Tiền ship thu hộ', '30.000'], ['Khách trả (gồm ship)', '1.045.000'], ['Tiền mặt', '1.045.000'], ['Khách thanh toán', '1.065.000'], ['Tiền trả lại khách', '20.000']]]);
    // tiền mặt chỉ đủ tiền ship: đơn không còn khoản tiền mặt nào mà bill vẫn phải có dòng tiền mặt và tiền trả lại
    expect(of(buildBill(don({ ship, change: '20000', payments: [{ method: 'CK', amount: '1015000', tendered: null }] }), C).payment)).toMatchObject({ 'Tiền mặt': '30.000', 'Chuyển khoản': '1.015.000', 'Khách thanh toán': '1.065.000', 'Tiền trả lại khách': '20.000' });
    // nợ cả tiền hàng, chỉ trả tiền ship
    expect(of(buildBill(don({ ship, change: '0', debt: '1015000', payments: [] }), C).payment)).toEqual({ 'Tiền ship thu hộ': '30.000', 'Khách trả (gồm ship)': '1.045.000', 'Tiền mặt': '30.000', 'Khách thanh toán': '30.000', 'Còn nợ': '1.015.000' });
  });
  it('đơn đổi hàng: tiền hàng trả đối trừ là một dòng, đối trừ hết thì không ghi chưa thanh toán', () => {
    expect(of(buildBill(don({ payments: [], offset: '1015000', change: '0' }), C).payment)).toEqual({ 'Đối trừ hàng trả': '1.015.000' });
    expect(of(buildBill(don({ payments: [{ method: 'CK', amount: '15000', tendered: null }], offset: '1000000', change: '0' }), C).payment)).toEqual({ 'Đối trừ hàng trả': '1.000.000', 'Chuyển khoản': '15.000' });
  });
  it('nhiều hình thức: mỗi hình thức một dòng; chỉ chuyển khoản thì không có tiền trả lại', () => {
    const split = buildBill(don({ change: '0', payments: [{ method: 'TM', amount: '15000', tendered: null }, { method: 'CK', amount: '1000000', tendered: null }] }), C).payment;
    expect(split.map((r) => r.label)).toEqual(['Tiền mặt', 'Chuyển khoản', 'Khách thanh toán', 'Tiền trả lại khách']);
    expect(buildBill(don({ change: '0', payments: [{ method: 'CK', amount: '1015000', tendered: null }] }), C).payment).toEqual([{ label: 'Chuyển khoản', value: '1.015.000' }]);
  });
  it('số điện thoại khách chỉ hiện 4 số cuối; khách lẻ không có dòng khách', () => {
    expect(maskPhone(' 0900000123 ')).toBe('******0123');
    const named = buildBill(don({ partner_name: 'Chị Hoa', partner_phone: '0900000123' }), C);
    expect(of(named.meta)).toMatchObject({ 'Khách hàng': 'Chị Hoa', 'Số điện thoại': '******0123' });
    expect(renderBill(named)).not.toContain('0900000123');
    expect(buildBill(don(), C).meta.map((r) => r.label)).toEqual(['Số HĐ', 'Ngày', 'Thu ngân']);
  });
  it('tên hàng, tên khách có ký tự HTML được thoát', () => {
    const html = renderBill(buildBill(don({ partner_name: '<img src=x onerror=alert(1)>', lines: [line({ name: '<script>x</script>' })] }), C));
    expect(html).not.toMatch(/<img|<script/);
  });
  it('khổ giấy 80 mm theo chiều cao bill, không dưới 40 mm', () => {
    expect(pageCss(960)).toBe('@page { size: 80mm 256mm; margin: 0; }');
    expect(pageCss(10)).toBe('@page { size: 80mm 40mm; margin: 0; }');
    expect(billDocument(buildBill(don(), C))).toContain('width: 72mm');
  });
});

describe('L1-BILL danh sách đơn', () => {
  const server = (pages: number) => { const seen: unknown[] = []; const call = (async (_a: string, input: { cursor?: string }) => { seen.push(input.cursor); const n = Number(input.cursor ?? 0) + 1;
    return { items: [{ sale_id: `s${n}` }], next_cursor: n < pages ? String(n) : null }; }) as unknown as KeyedCall; return { seen, api: ordersApi(call) }; };
  it('đi hết các trang theo con trỏ của máy chủ', async () => {
    const { seen, api } = server(3);
    expect(await api.list('Q1', '2026-12-01', '2026-12-27')).toMatchObject({ rows: [{ sale_id: 's1' }, { sale_id: 's2' }, { sale_id: 's3' }], truncated: false });
    expect(seen).toEqual([undefined, '1', '2']);
  });
  it('quá trần thì dừng và báo bị cắt; bỏ màn giữa chừng thì thôi hỏi', async () => {
    const big = await server(MAX_PAGES + 1).api.list('Q1', 'a', 'b');
    expect([big.rows.length, big.truncated]).toEqual([MAX_PAGES, true]);
    const { seen, api } = server(9);
    await api.list('Q1', 'a', 'b', '', () => seen.length >= 2);
    expect(seen).toHaveLength(2);
  });
  it('địa chỉ mở một đơn đi về đúng mã đơn', () => {
    const h = orderHash('kiot.sale:01ABC');
    expect([isOrdersHash(h), orderOf(h), orderOf('#/don-hang'), isOrdersHash('#/don-hangx')]).toEqual([true, 'kiot.sale:01ABC', null, false]);
  });
});
