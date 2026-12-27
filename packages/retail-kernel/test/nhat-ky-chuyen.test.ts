// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — kỳ vọng chép tay từ open-pos@104b3075 class-tgs-pos-ajax-internal-transfer.php describe_log và khoChuyen.ts DIFF_LABEL.
import { describe, expect, it } from 'vitest';
import { diffSummary, transferDiff, transferEvent, type TransferShot } from '../src/index.js';

const L = (line_key: string, sku: string, qty_base: string, note = '') => ({ line_key, sku, qty_base, note });
const S = (o: Partial<TransferShot> = {}): TransferShot => ({ status: 'draft', note: '', lines: [L('a', 'A', '2'), L('b', 'B', '5')], receipts: [], from_kho: 'K1', to_kho: 'K2', ...o });
const r = (n: number, kind: 'receipt' | 'settlement', cancelled = false) => ({ n, kind, cancelled, note: '' });

describe('L4-NHAT-KY nhật ký phiếu chuyển kho', () => {
  it('thay đổi trước → sau: đổi số, ghi chú dòng, thêm, bỏ, đổi mã ở cùng dòng, ghi chú phiếu, kho', () => {
    const b = S({ note: 'gấp', to_kho: 'K3', lines: [L('a', 'A', '3', 'vỡ'), L('c', 'C', '1')] });
    expect(transferDiff(S(), b)).toEqual([{ k: 'kho', sku: '', from: 'K1 → K2', to: 'K1 → K3' }, { k: 'note', sku: '', from: '', to: 'gấp' }, { k: 'qty', sku: 'A', from: '2', to: '3' }, { k: 'line_note', sku: 'A', from: '', to: 'vỡ' }, { k: 'add', sku: 'C', from: '', to: '1' }, { k: 'remove', sku: 'B', from: '5', to: '' }]);
    expect(diffSummary(transferDiff(S(), b))).toBe('Đổi kho · Đổi ghi chú phiếu · Đổi SL 1 dòng · Thêm 1 dòng · Bỏ 1 dòng · Đổi ghi chú 1 dòng');
    expect(transferDiff(S(), S({ lines: [L('a', 'Z', '2'), L('b', 'B', '5')] })).map((d) => [d.k, d.sku])).toEqual([['remove', 'A'], ['add', 'Z']]);
    expect([transferDiff(null, b), transferDiff(b, b), diffSummary([])]).toEqual([[], [], '']);
  });
  it('mỗi bước một tên việc; nhận thiếu, biên bản, huỷ có tông cần chú ý', () => {
    const di = S({ status: 'shipped' }), thieu = S({ status: 'receiving', receipts: [r(1, 'receipt')] }), bb = S({ status: 'received', receipts: [r(1, 'receipt'), r(2, 'settlement')] });
    const t = (a: TransferShot | null, b: TransferShot) => { const e = transferEvent(a, b); return `${e.event}/${e.tone}`; };
    expect([t(null, S()), t(null, di), t(S(), di), t(S(), S({ note: 'x' })), t(S(), S({ lines: [] }))]).toEqual(['created/blue', 'created_shipped/blue', 'shipped/green', 'noted/amber', 'edited/amber']);
    expect([t(di, thieu), t(di, S({ status: 'received', receipts: [r(1, 'receipt')] })), t(thieu, bb), t(bb, S({ status: 'receiving', receipts: [r(1, 'receipt'), r(2, 'settlement', true)] })), t(thieu, S({ status: 'shipped', receipts: [r(1, 'receipt', true)] }))])
      .toEqual(['received_short/amber', 'received/green', 'settled/amber', 'unsettled/amber', 'unreceived/amber']);
    expect([t(di, S({ status: 'rejected' })), t(thieu, S({ status: 'cancelled', receipts: [r(1, 'receipt', true)] })), t(di, { ...di, note: 'y' })]).toEqual(['rejected/red', 'cancelled/red', 'noted/amber']);
  });
});
