// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — chuỗi VietQR, ma trận mã QR và luật khớp giao dịch ngân hàng với đơn (thuần).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasToken, isCredit, matchTransfer, qrMatrix, transferContent, transferToken, vietQr, type BankTxn } from '../src/index.js';

const TK = { bin: '970415', account: '1020304050' };
const txn = (o: Partial<BankTxn>): BankTxn => ({ id: '1', number: 'FT1', time: '', amount: '100000', description: 'TT QR HD001 CN1', status: '00', direction: '', customer: '', account: '', virtual_account: '', branch: '', terminal: '', method: '', ...o });
/** Đọc lại chuỗi EMVCo: mã trường → giá trị. */
const doc = (s: string): Record<string, string> => { const o: Record<string, string> = {}; for (let i = 0; i < s.length;) { const n = Number(s.slice(i + 2, i + 4)); o[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + n); i += 4 + n; } return o; };
const crc = (s: string) => { let c = 0xffff; for (const x of Buffer.from(s)) { c ^= x << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); };

describe('L2-QR-GD chuỗi VietQR', () => {
  it('đúng tài khoản, số tiền, nội dung và mã kiểm; phần lẻ .00 vẫn là đồng chẵn', () => {
    expect(crc('123456789')).toBe('29B1');
    const s = vietQr({ ...TK, amount: '250000.00', content: 'TT QR HD001 CN1' }), o = doc(s), t = doc(o['38']!);
    expect([o['00'], o['01'], o['53'], o['54'], o['58'], doc(o['62']!)['08']]).toEqual(['01', '12', '704', '250000', 'VN', 'TT QR HD001 CN1']);
    expect([t['00'], doc(t['01']!), t['02']]).toEqual(['A000000727', { '00': TK.bin, '01': TK.account }, 'QRIBFTTA']);
    expect(o['63']).toBe(crc(s.slice(0, -4)));
  });
  it('số tiền có xu, bằng 0, tài khoản sai thì không dựng mã', () => {
    for (const x of [{ amount: '1000.50' }, { amount: '0' }, { bin: '97041' }, { account: '' }, { account: '12 34' }]) expect(() => vietQr({ ...TK, amount: '1000', content: 'A', ...x })).toThrow(RangeError);
  });
  it('mã trong nội dung chỉ còn chữ và số, mã đơn đứng trước mã cửa hàng', () => {
    expect([transferToken('HD-001/đà'), transferContent('HD-001', 'cn 1'), transferContent('HD1')]).toEqual(['HD001DA', 'TT QR HD001 CN1', 'TT QR HD1']);
  });
});

describe('L2-QR-GD khớp giao dịch', () => {
  it('mã phải đứng riêng, đúng số tiền; sai tiền thì báo; đúng cả hai luôn thắng dù đứng sau', () => {
    expect([hasToken('MBVCB.1.TT QR hd001 CN1.CT', 'HD-001'), hasToken('TT QR HD0012', 'HD001'), hasToken('XHD001', 'HD001'), hasToken('bất kỳ', '')]).toEqual([true, false, false, false]);
    expect(['CT HD-2026-0001', 'HD20260001.CT', 'hd 2026 0001', 'HD-2026-00012', 'HD-2026'].map((d) => hasToken(d, 'HD-2026-0001'))).toEqual([true, true, true, false, false]);
    const sai = txn({ id: 'a', amount: '99999' }), dung = txn({ id: 'b' });
    expect(matchTransfer([sai, dung], 'HD001', '100000')).toEqual({ state: 'match', txn: dung });
    expect(matchTransfer([sai], 'HD001', '100000.00')).toEqual({ state: 'mismatch', txn: sai });
    expect(matchTransfer([txn({ description: 'HD002' })], 'HD001', '100000')).toEqual({ state: 'none' });
  });
  it('khoản ghi nợ, giao dịch lỗi, số tiền không đọc được thì bỏ qua', () => {
    expect(matchTransfer([txn({ direction: 'DEBIT' }), txn({ status: '05' }), txn({ amount: '-100000' }), txn({ amount: '100.000' })], 'HD001', '100000')).toEqual({ state: 'none' });
    expect([isCredit({ status: '', direction: '' }), isCredit({ status: 'success', direction: 'credit' }), isCredit({ status: '00', direction: 'OUT' })]).toEqual([true, true, false]);
  });
});

describe('L2-QR-GD ma trận mã QR', () => {
  // vân tay của ma trận đã được máy quét khác (jsQR) đọc lại đúng nguyên văn, đủ mọi độ dài 1–213
  const van = (s: string) => createHash('sha256').update(qrMatrix(s).map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16);
  it('ba độ dài mẫu ra đúng ma trận; quá sức chứa thì báo', () => {
    expect([van('HELLO'), van('x'.repeat(130)), van('y'.repeat(213))]).toEqual(['c346c75add569873', 'e1bb8bfd76849792', '3bb4dc258df63cd7']);
    expect(() => qrMatrix('z'.repeat(214))).toThrow();
  });
});
