// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:15 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — phiếu kế toán lập trong danh sách đơn: lọc, gộp, không cộng, Excel, câu báo. Đối chiếu open-pos@104b3075:react/src/features/orders/ketoanOrders.test.ts.
import { describe, expect, it } from 'vitest';
import { saleT } from '../src/i18n/sale';
import type { OrderRow } from '../src/model/orders/api';
import { isLedger, ledgerIdOf, ledgerNote, ledgerRow, mergeRows, wantsLedger, wantsSales, type LedgerItem, type LedgerList } from '../src/model/orders/ledger';
import { countText, methodText, orderSheet, owedOf, paidBy, paidOf, sumsOf } from '../src/model/orders/list';

const t = saleT('vi'), f = { locale: 'vi-VN', timeZone: 'Asia/Ho_Chi_Minh' };
const item = (x: Partial<LedgerItem> = {}): LedgerItem => ({ doc_id: 'a-1', doc_no: 'BL2612-0001', business_date: '2026-12-28', created_at: '2026-12-28T05:00:00.000Z', partner_code: 'KH1', partner_name: 'Hoa', partner_phone: '0900000111', in_catalog: true,
  total: '97200', paid: '50000', debt: '47200', items: '3', payments: [{ method: 'TM', amount: '50000' }], channel: '', ...x });
const sale = (at: string, total = '100000'): OrderRow => ({ sale_id: `kiot.sale:${at}`, sale_no: 'Q1-1', business_date: '2026-12-28', quay: 'Q1', partner_name: '', partner_phone: '', total, payment_status: 'paid', sale_status: 'confirmed', accounting_status: '', payments: [{ method: 'TM', amount: total }],
  paid_total: total, debt: '0', debt_remaining: '0', offset: '0', qr_waiting: '0', items: '1', created_at: at, created_by_name: 'Lan', source_name: 'Tại quầy', z_code: '' });
const list = (x: Partial<LedgerList> = {}): LedgerList => ({ linked: true, items: [], truncated: false, synced_at: null, covered_from: '2026-09-28', problem: '', ...x });

describe('L2-BH10 phiếu kế toán trong danh sách đơn', () => {
  it('chỉ hỏi phiếu kế toán khi trạng thái là mọi hoặc Hoàn tất và nguồn là mọi hoặc Kế toán; nguồn Kế toán thì không hỏi đơn quầy', () => {
    const at = (state: Parameters<typeof wantsLedger>[0]['state'], source: string) => [wantsLedger({ state, source }), wantsSales({ state, source })];
    expect([at('', ''), at('completed', ''), at('cancelled', ''), at('awaiting_payment', 'ke-toan'), at('', 'ZALO'), at('', 'ke-toan')]).toEqual([[true, true], [true, true], [false, true], [false, false], [false, true], [true, false]]);
    expect(wantsLedger({ state: '', source: '', printed: 'no' })).toBe(false); // dấu in bill chỉ có ở đơn của quầy
  });
  it('gộp mới nhất trước; dòng kế toán có đã thu, nợ, nguồn riêng; mã mở chi tiết không lẫn với đơn quầy', () => {
    const k = ledgerRow(item(), t), rows = mergeRows([sale('2026-12-28T06:00:00.000Z'), sale('2026-12-28T04:00:00.000Z')], [k]);
    expect(rows.map(isLedger)).toEqual([false, true, false]);
    expect([paidOf(k), owedOf(k), k.source_name, paidBy(k, t)]).toEqual(['50000', '47200', 'Kế toán', 'Tiền mặt + Ghi nợ']);
    expect([ledgerIdOf(k.sale_id), ledgerIdOf('kiot.sale:01'), ledgerIdOf(null)]).toEqual(['a-1', null, null]);
    expect([ledgerRow(item({ in_catalog: false }), t).ledger, k.ledger]).toEqual([{ partner_code: '' }, { partner_code: 'KH1' }]);
    expect([methodText('VNPAY', t), methodText('CK', t)]).toEqual(['VNPAY', 'Chuyển khoản']);
  });
  it('dòng cộng và tổng Excel không có tiền phiếu kế toán, nhưng nói rõ có bao nhiêu phiếu; tệp vẫn có dòng đó', () => {
    const rows = [sale('2026-12-28T06:00:00.000Z'), ledgerRow(item(), t)];
    expect(sumsOf(rows)).toEqual({ orders: 1, total: '100000', paid: '100000', owed: '0', items: '1', ledger: 1 });
    expect([countText(rows, t, 'o_count'), countText(rows.slice(0, 1), t, 'o_count')]).toEqual(['1 đơn · 1 phiếu kế toán (không cộng)', '1 đơn']);
    const sheet = orderSheet(rows, t, f);
    expect(sheet[2]!.slice(1, 3)).toEqual(['BL2612-0001', 'Hoa']);
    expect(sheet[3]!.slice(1, 9)).toEqual(['Tổng 1 đơn · 1 phiếu kế toán (không cộng)', '', '', '', { n: '100000' }, { n: '100000' }, { n: '0' }, { n: '1' }]);
  });
  it('câu báo: chưa nối thì im lặng; hỏng, thiếu quyền, quá nhiều, hỏi trước ngày có dữ liệu thì nói rõ', () => {
    expect([ledgerNote(null, ''), ledgerNote(list({ linked: false, covered_from: null }), ''), ledgerNote(list(), '2026-09-28')]).toEqual([null, null, null]);
    expect([ledgerNote('failed', ''), ledgerNote(list({ problem: 'permission' }), ''), ledgerNote(list({ truncated: true }), '2026-12-01')].map((x) => x!.key)).toEqual(['ol_kt.unreachable', 'ol_kt.permission', 'ol_kt.cut']);
    expect([ledgerNote(list(), ''), ledgerNote(list(), '2026-09-27')]).toEqual([{ key: 'ol_kt.covered', from: '2026-09-28' }, { key: 'ol_kt.covered', from: '2026-09-28' }]);
    for (const p of ['unreachable', 'permission', 'missing', 'bad_rows', 'cut', 'covered']) expect(t(`ol_kt.${p}`)).not.toContain('ol_kt');
  });
});
