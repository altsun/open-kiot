// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:38 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — danh sách đơn: chữ từng cột, đã thu và còn nợ, dòng cộng, tệp Excel, nút hoá đơn theo trạng thái. Đối chiếu open-pos@104b3075:react/src/features/orders/orderRows.test.ts.
import { describe, expect, it } from 'vitest';
import { saleT } from '../src/i18n/sale';
import type { KeyedCall } from '../src/model/http';
import { ordersApi, type OrderRow } from '../src/model/orders/api';
import { codeText, customerText, orderSheet, owedOf, paidBy, paidOf, saleTaxOf, sheetName, sumsOf } from '../src/model/orders/list';
import { readBook } from '../src/model/stock/workbook';
import { writeBook } from '../src/model/xlsx';

const t = saleT('vi'), f = { locale: 'vi-VN', timeZone: 'Asia/Ho_Chi_Minh' };
const row = (x: Partial<OrderRow> = {}): OrderRow => ({ sale_id: 's', sale_no: 'Q1-1', business_date: '2026-12-28', quay: 'Q1', partner_name: '', partner_phone: '', total: '100000', payment_status: 'paid', sale_status: 'confirmed', accounting_status: 'pending',
  payments: [{ method: 'TM', amount: '100000' }], paid_total: '100000', debt: '0', debt_remaining: '0', offset: '0', qr_waiting: '0', items: '1', created_at: '2026-12-28T03:04:00.000Z', created_by_name: 'Lan', source_name: 'Tại quầy', z_code: '', ...x });

describe('L2-DHQL danh sách đơn', () => {
  it('đã thu và nợ: thu nợ sau tính vào đã thu, chuyển khoản chưa về là còn phải thu, đối trừ hàng trả là đã thu, đơn huỷ bằng 0', () => {
    const xs = [row({ debt: '60000.5', debt_remaining: '20000.5', paid_total: '39999.5' }), row({ sale_status: 'awaiting_payment', qr_waiting: '70000', paid_total: '30000' }), row({ offset: '40000', paid_total: '60000' }), row({ sale_status: 'voided', debt_remaining: '100000', qr_waiting: '5' })];
    expect(xs.map((r) => [paidOf(r), owedOf(r)])).toEqual([['79999.5', '20000.5'], ['30000', '70000'], ['100000', '0'], ['0', '0']]);
    expect(sumsOf([...xs, row({ items: '1.5' })])).toEqual({ orders: 5, total: '500000', paid: '309999.5', owed: '90000.5', items: '5.5', ledger: 0 });
  });
  it('mã đơn kèm +Z và trạng thái; khách không tên lấy số điện thoại; hình thức nối bằng dấu cộng', () => {
    expect([row(), row({ z_code: 'Q1-1Z' }), row({ z_code: 'Q1-1Z', sale_status: 'voided' }), row({ sale_status: 'awaiting_payment' })].map((r) => codeText(r, t))).toEqual(['Q1-1', 'Q1-1 +Z', 'Q1-1 +Z (Đã huỷ)', 'Q1-1 (Chờ QR)']);
    // [2026-12-31 07:14 PM Johnny Chu - Chu Hoàng Anh] MM-5 — lọc trên màn theo số khách cầm phải ra đúng đơn
    expect([row({ printed_no: 'Q1-1' }), row({ printed_no: 'DP12AB34CD', z_code: 'Q1-1Z' })].map((r) => codeText(r, t))).toEqual(['Q1-1', 'Q1-1 (phiếu in DP12AB34CD) +Z']);
    expect([row(), row({ partner_phone: '0900000111' }), row({ partner_name: 'Hoa', partner_phone: '0900000111' })].map((r) => customerText(r, t))).toEqual(['Khách lẻ', '0900000111', 'Hoa']);
    expect(paidBy(row({ qr_waiting: '1', debt: '1' }), t).split(' + ')).toHaveLength(3);
  });
  it('tệp Excel đúng các dòng đưa vào và dòng tổng; mã số 0 đầu còn nguyên, chữ như công thức vẫn là chữ, số lẻ không làm tròn', async () => {
    const name = '=HYPERLINK("x") & <b>\u0001Hoa</b>';
    const book = await readBook(writeBook('Đơn/hàng [1]', orderSheet([row({ partner_name: name, partner_phone: '0900000111', source_name: 'Zalo' }), row({ sale_no: 'Q1-2', total: '9007199254740993.25', items: '1.5' })], t, f), [6, 22]));
    expect(book[0]).toEqual(['STT', 'Mã đơn', 'Khách hàng', 'SĐT', 'Thanh toán', 'Tổng tiền', 'Đã thu', 'Nợ', 'Số món', 'Ngày tạo', 'Nhân viên', 'Nguồn bán']);
    expect(book[1]).toEqual(['1', 'Q1-1', '=HYPERLINK("x") & <b>Hoa</b>', '0900000111', 'Tiền mặt', '100000', '100000', '0', '1', book[1]![9], 'Lan', 'Zalo']);
    expect(book[1]![9]).toContain('10:04');
    expect(book[2]!.slice(0, 3)).toEqual(['2', 'Q1-2', 'Khách lẻ']);
    expect(book[3]!.slice(1)).toEqual(['Tổng 2 đơn', '', '', '', '9007199254840993.25', '9007199254840993.25', '0', '2.5']);
    expect(book).toHaveLength(4);
    const owed = await readBook(writeBook('x', orderSheet([row({ debt: '60000', debt_remaining: '20000', paid_total: '40000' })], t, f)));
    expect(owed.slice(1).map((r) => r.slice(5, 8))).toEqual([['100000', '80000', '20000'], ['100000', '80000', '20000']]); // đã thu nợ một phần
    // tệp không nén nên đọc thẳng được XML: Excel không mở tệp có dấu < hay & chưa thoát
    const xml = new TextDecoder().decode(writeBook('A&B', [['a<b>&"c"']]));
    expect(xml).toContain('a&#60;b&#62;&#38;&#34;c&#34;</t>'); expect(xml).toContain('name="A&#38;B"');
  });
  it('ô số chỉ nhận chuỗi số; tên tệp theo khoảng ngày và giờ xuất, ngày bỏ trống thì bỏ', () => {
    expect(() => writeBook('x', [[{ n: '1<2' }]])).toThrow();
    const at = new Date(2026, 11, 28, 9, 5);
    expect([sheetName('2026-12-01', '2026-12-28', at), sheetName('', '', at)]).toEqual(['don-hang-2026-12-01-2026-12-28-20261228-0905.xlsx', 'don-hang-20261228-0905.xlsx']);
  });
  it('gửi nguồn bán cho máy chủ ở mọi trang, giữ tổng số đơn của cả bộ lọc', async () => {
    const seen: unknown[] = [];
    const call = (async (_a: string, i: { source?: string; cursor?: string }) => { seen.push([i.source, i.cursor]); return { items: [row()], next_cursor: i.cursor ? null : '1', total: i.cursor ? 0 : 7001 }; }) as unknown as KeyedCall;
    expect(await ordersApi(call).list('Q1', 'a', 'b', '', () => false, 'ZALO')).toMatchObject({ truncated: false, total: 7001, rows: [{}, {}] });
    expect(seen).toEqual([['ZALO', undefined], ['ZALO', '1']]);
    expect(t('o_cut', { n: 5000, total: 7001 })).toContain('có 7001 đơn, mới tải 5000');
  });
  it('nút hoá đơn: chỉ khi Kiot phát hành; đã xong thì không còn nút gửi', () => {
    const x = (state: Parameters<typeof saleTaxOf>[0]['state'], rest = {}) => saleTaxOf({ issuer: 'kiot', state, invoice_no: '', all_z: false, ...rest });
    expect([x('none'), x('none', { all_z: true }), x('queued'), x('issued', { invoice_no: '1' }), x('issue_error'), x('cqt_error', { invoice_no: '1' }), x('done', { invoice_no: '1' })]).toEqual(['send', 'skipped', 'running', 'running', 'retry', 'cqt', 'done']);
    expect([x('none', { issuer: 'accounting' }), x('done', { issuer: 'accounting' }), x('none', { issuer: 'none' })]).toEqual(['hidden', 'hidden', 'hidden']);
  });
});
