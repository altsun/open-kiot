// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 12:05 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — vector đơn chờ tiền QR: open-ketoan apps/api/test/nt-bh-009-pos-thanh-toan-qr.test.ts (660.000; chia 330.000 + 330.000; sau ngày bán), nt-bh-005 lệch chuẩn 11.
import { describe, expect, it } from 'vitest';
import { QR_HOLD_MS, refuseCancel, refuseReceived, refuseRenew, settlePayments, shiftNumbers, splitWaiting } from '../src/index.js';

const s = (o: object = {}) => ({ status: 'awaiting_payment', saleNo: 'HD1', businessDate: '2026-12-27', today: '2026-12-27', waiting: '660000', ...o });

describe('L2-HUY đơn chờ tiền QR (luật thuần)', () => {
  it('trả hết bằng QR: chưa thu đồng nào; chia tiền: chỉ phần QR là chưa thu, nợ giữ nguyên', () => {
    const full = [{ method: 'QR', amount: '660000' }];
    expect(splitWaiting(full, settlePayments('660000', full).paidTotal)).toEqual({ paidTotal: '0', waiting: '660000', index: 0, paymentStatus: 'unpaid' });
    const part = [{ method: 'TM', amount: '200000' }, { method: 'QR', amount: '330000' }];
    expect(splitWaiting(part, settlePayments('660000', part, '130000').paidTotal)).toEqual({ paidTotal: '200000', waiting: '330000', index: 1, paymentStatus: 'partially_paid' });
    expect(QR_HOLD_MS).toBe(300_000);
  });
  it('không có phần QR thì không có gì để chờ', () => {
    expect(() => splitWaiting([{ method: 'TM', amount: '660000' }], '660000')).toThrow(/phần trả bằng QR/);
  });
  it('nhận tiền: sai số tiền, đơn đã huỷ, bấm tay sau ngày bán đều từ chối; ngân hàng báo có sau ngày bán vẫn nhận', () => {
    expect(refuseReceived(s(), { source: 'manual', amount: '660000.00' })).toBeNull();
    expect(refuseReceived(s(), { source: 'bank', amount: '600000' })).toMatchObject({ kind: 'validation', code: 'PAYMENT_MISMATCH', details: { expected: '660000', amount: '600000' } });
    expect(refuseReceived(s({ status: 'voided' }), { source: 'bank', amount: '660000' })).toMatchObject({ kind: 'conflict', code: 'SALE_VOIDED' });
    expect(refuseReceived(s({ today: '2026-12-28' }), { source: 'manual', amount: '660000' })).toMatchObject({ kind: 'conflict', code: 'QR_EXPIRED' });
    expect(refuseReceived(s({ today: '2026-12-28' }), { source: 'bank', amount: '660000' })).toBeNull();
  });
  it('mã mới: chỉ trong ngày bán và đơn chưa huỷ', () => {
    expect(refuseRenew(s())).toBeNull();
    expect(refuseRenew(s({ today: '2026-12-28' }))?.code).toBe('QR_EXPIRED');
    expect(refuseRenew(s({ status: 'voided' }))?.code).toBe('SALE_VOIDED');
  });
  it('huỷ: chỉ đơn đang chờ; đơn hoàn tất, đã trả một phần, đã trả hết đều phải lập phiếu trả', () => {
    expect(refuseCancel('awaiting_payment')).toBeNull();
    expect(refuseCancel('voided')).toBeNull();
    for (const x of ['confirmed', 'partially_returned', 'returned']) expect(refuseCancel(x)).toMatchObject({ kind: 'conflict', code: 'CANCEL_COMPLETED' });
  });
  it('số liệu ca: đơn chờ không vào doanh thu, két, ghi nợ; là việc dở của ca', () => {
    const n = shiftNumbers({ openingCash: '100000', sales: [
      { ref: 'HD1', status: 'awaiting_payment', total: '660000', debt: '130000', payments: [{ method: 'TM', amount: '200000' }] },
      { ref: 'HD2', status: 'confirmed', total: '50000', payments: [{ method: 'TM', amount: '50000' }] }] });
    expect(n).toMatchObject({ orderCount: 1, total: '50000', cashSales: '50000', expectedCash: '150000', debtSales: '0', debtOrderCount: 0,
      blockers: [{ kind: 'awaiting_payment', ref: 'HD1', message: 'Đơn HD1 còn chờ trả tiền' }] });
  });
});
