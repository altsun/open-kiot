// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:23 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER-GIAY — voucher giấy trong hộp chia tiền: tick điền số tờ còn vừa, gõ tay phải đúng bội số, phần gửi máy chủ, dòng trên bill.
import { describe, expect, it } from 'vitest';
import { checkPaper, toScaled } from '@open-kiot/retail-kernel';
import { withoutBrand } from '../src/model/sale/vouchers';
import { initialSplit, setAmount, sheetIssue, sheetsOf, splitIssue, splitParts, toggleRow, type SplitRow } from '../src/model/sale/split';

const V50 = { code: '50K', name: 'Voucher 50K', denomination: '50000' }, V20 = { code: '20K', name: 'Voucher 20K', denomination: '20000' }, ALL = ['TM', 'POS'] as const;
const mo = (total: string) => initialSplit(total, 'POS', ALL, [V50, V20]), bo = (total: string) => toggleRow(mo(total), 1, total, 'POS'); // bỏ tick dòng cân bằng

describe('L1-VOUCHER-GIAY chia tiền có voucher giấy', () => {
  it('mỗi loại một dòng, chưa tick; tick thì điền số tờ tối đa còn vừa, bỏ tick về 0, phần dư dồn về dòng cân bằng', () => {
    expect(mo('130000').map((r) => [r.voucher?.code ?? r.method, r.active, r.amount])).toEqual([['TM', false, '0'], ['POS', true, '130000'], ['50K', false, '0'], ['20K', false, '0']]);
    const hai = toggleRow(toggleRow(bo('130000'), 2, '130000', 'POS'), 3, '130000', 'POS');
    expect(hai.slice(2).map((r) => [r.amount, sheetsOf(r)])).toEqual([['100000', 2], ['20000', 1]]);
    expect(splitIssue(hai, '130000', null)).toEqual({ code: 'short', amount: '10000' });
    const dung = toggleRow(hai, 1, '130000', 'POS');
    expect(splitIssue(dung, '130000', null)).toBeNull();
    expect(splitParts(dung, null)).toEqual([{ method: 'POS', amount: '10000' }, { method: 'VOUCHER', amount: '100000', voucher_type: '50K', voucher_count: 2 }, { method: 'VOUCHER', amount: '20000', voucher_type: '20K', voucher_count: 1 }]);
    expect(toggleRow(dung, 2, '130000', 'POS').map((r) => r.amount)).toEqual(['0', '110000', '0', '20000']);
  });
  it('gõ lẻ mệnh giá thì báo bội số gần nhất phía dưới, chưa đủ một tờ thì báo, và chưa xác nhận được', () => {
    const le = setAmount(mo('130000'), 2, '70000', '130000', 'POS');
    expect([sheetIssue(le[2]!), sheetsOf(le[2]!), splitIssue(le, '130000', null)]).toEqual([{ code: 'multiple', nearest: '50000' }, null, { code: 'sheets' }]);
    const it = toggleRow(bo('30000'), 2, '30000', 'POS');
    expect([it[2]!.active, sheetIssue(it[2]!), splitIssue(it, '30000', null)]).toEqual([true, { code: 'none' }, { code: 'sheets' }]);
  });
  it('mọi dãy thao tác: xác nhận được thì tổng đúng tổng đơn và máy chủ nhận mọi phần voucher', () => {
    let x = 11, passed = 0;
    const rnd = (k: number) => (x = (x * 48271) % 2147483647) % k;
    for (let run = 0; run < 2000; run++) {
      const total = String(1000 * (1 + rnd(400)));
      let rows: SplitRow[] = mo(total);
      for (let step = 0; step < 4; step++) rows = rnd(2) ? toggleRow(rows, rnd(4), total, 'POS') : setAmount(rows, rnd(4), String(10000 * rnd(12)), total, 'POS');
      if (splitIssue(rows, total, null)) continue;
      const parts = splitParts(rows, null);
      expect(parts.reduce((t, p) => t + toScaled(p.amount, 2), 0n)).toBe(toScaled(total, 2));
      for (const p of parts) if (p.voucher_type) { passed++; checkPaper([V50, V20].find((v) => v.code === p.voucher_type)!, p.amount, p.voucher_count!); }
    }
    expect(passed).toBeGreaterThan(20);
  });
  it('voucher giấy trùng tiền với voucher hãng vẫn còn trong danh sách khoản thu', () => {
    const giay = { method: 'VOUCHER', amount: '50000', voucher: { name: 'Voucher 50K', count: 1, denomination: '50000' } }, hang = { method: 'VOUCHER', amount: '50000' };
    expect(withoutBrand([giay, hang], [{ code: 'HANG', issuer: 'brand', amount: '50000' }] as never)).toEqual([giay]);
  });
});
