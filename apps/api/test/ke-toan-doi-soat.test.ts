// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:25 PM Johnny Chu - Chu Hoàng Anh] P4-4 — đối soát ngày, phần thuần: mỗi kiểu lệch ra đúng một kết quả; chờ duyệt không bao giờ tính là đã ghi sổ.
import { describe, expect, it } from 'vitest';
import { compareDay, DAY_RESULTS, type DayResult, type KiotDoc } from '../src/ke-toan/doi-soat.js';
import type { LedgerDayRow } from '../src/ke-toan/port.js';

const kiot = (x: Partial<KiotDoc> = {}): KiotDoc => ({ doc_ref: 'kiot.sale:A', doc_no: 'HD1', total: '100000.00', ledger: 'post', sent: true, ...x });
const row = (x: Partial<LedgerDayRow> = {}): LedgerDayRow => ({ docKey: 'kiot.sale:A', docNo: 'HD1', status: 'posted', total: '100000', ...x });

describe('đối soát ngày', () => {
  const CASES: [string, KiotDoc[], LedgerDayRow[], DayResult, boolean][] = [
    ['đã ghi sổ', [kiot()], [row()], 'posted', true],
    ['chờ duyệt', [kiot()], [row({ status: 'pending' })], 'waiting_approval', true],
    ['giữ lại theo cắt chuyển', [kiot({ ledger: 'hold', sent: false })], [], 'held', true],
    ['chưa gửi', [kiot({ sent: false })], [], 'not_sent', false],
    ['không vào hàng đợi', [kiot({ ledger: null, sent: false })], [], 'not_queued', false],
    ['Kiot tưởng đã tới mà Kế toán không có', [kiot()], [], 'missing_in_ledger', false],
    ['lệch tiền một xu', [kiot({ total: '100000.01' })], [row()], 'amount_differs', false],
    ['Kế toán báo lỗi định khoản', [kiot()], [row({ status: 'error' })], 'ledger_error', false],
    ['Kế toán đã huỷ', [kiot()], [row({ status: 'cancelled' })], 'cancelled_in_ledger', false],
    ['đơn chờ tiền đã huỷ, Kế toán không có', [kiot({ voided: true, sent: false })], [], 'voided', true],
    ['đơn chờ tiền đã huỷ, Kế toán đã huỷ', [kiot({ voided: true })], [row({ status: 'cancelled' })], 'voided', true],
    ['đơn đã huỷ mà Kế toán còn chờ duyệt huỷ', [kiot({ voided: true })], [row({ status: 'pending' })], 'cancel_waiting', false],
    ['chỉ có ở Kế toán', [], [row()], 'only_in_ledger', false],
    ['giữ lại mà Kế toán vẫn có, lệch tiền', [kiot({ ledger: 'hold', total: '1' })], [row()], 'amount_differs', false],
  ];
  it.each(CASES)('%s ⇒ %s', (_n, k, l, want, ok) => {
    const r = compareDay('2026-12-27', k, l);
    expect(r.ok).toBe(ok);
    expect(Object.entries(r.counts).filter(([, n]) => n)).toEqual([[want, 1]]);
    expect(r.differences.map((d) => d.result)).toEqual(ok ? [] : [want]);
  });
  it('mọi kết quả đều có ca', () => expect([...new Set(CASES.map((c) => c[3]))].sort()).toEqual([...DAY_RESULTS].sort()));
  it('đơn huỷ không tính doanh thu; phiếu thu QR cộng riêng, không cộng vào tiền bán', () => {
    const r = compareDay('2026-12-27', [kiot(), kiot({ doc_ref: 'kiot.sale:H', total: '7', voided: true }), kiot({ doc_ref: 'kiot.qr_receipt:A', total: '40000' }), kiot({ doc_ref: 'kiot.qr_receipt:B', total: '5' })],
      [row(), row({ docKey: 'kiot.qr_receipt:A', total: '40000' }), row({ docKey: 'kiot.qr_receipt:B', total: '5', status: 'pending' })]);
    expect(r).toMatchObject({ ok: true, sale_total: '100000', posted_sale_total: '100000', receipt_total: '40005', posted_receipt_total: '40000' });
  });
  it('cộng riêng bán / trả, đã ghi sổ không gồm chờ duyệt', () => {
    const r = compareDay('2026-12-27', [kiot(), kiot({ doc_ref: 'kiot.sale:B', total: '0.10' }), kiot({ doc_ref: 'kiot.sale:C', total: '0.20' }), kiot({ doc_ref: 'kiot.return:R', total: '30000' })],
      [row(), row({ docKey: 'kiot.sale:B', total: '0.1' }), row({ docKey: 'kiot.sale:C', total: '0.2', status: 'pending' }), row({ docKey: 'kiot.return:R', total: '30000' })]);
    expect(r).toMatchObject({ ok: true, sale_total: '100000.3', return_total: '30000', posted_sale_total: '100000.1', posted_return_total: '30000' });
  });
});
