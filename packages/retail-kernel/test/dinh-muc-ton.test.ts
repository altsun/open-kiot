// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:40 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — golden: open-ketoan@e387cf7f4 apps/api/test/ton-max.test.ts:53 (suggestMax 2×7 ⇒ 14, 0,3×7 ⇒ 3, 0 ⇒ 0);
//   open-pos@104b3075 class-tgs-pos-stock-max-sell-speed.php:217 (round(total / window, 4)), khoKetoan.ts:89 (cần nhập = max − tồn).
import { describe, expect, it } from 'vitest';
import { avgPerDay, maxStepBlocked, needQty, sameQty, suggestMax, type MaxStatus, type MaxStep } from '../src/index.js';

describe('L4-DINH-MUC định mức tồn', () => {
  it('bán / ngày chia cho đủ số ngày đo, 4 số lẻ', () => {
    expect([avgPerDay('14', 7), avgPerDay('10', 7), avgPerDay('0', 7), avgPerDay('5', 0)]).toEqual(['2', '1.4286', '0', '5']);
  });
  it('gợi ý = bán / ngày × số ngày cần đủ hàng, làm tròn lên, có bán thì ít nhất 1, không bán thì 0', () => {
    expect(suggestMax('14', 7, 7)).toBe('14'); expect(suggestMax('3', 10, 7)).toBe('3'); expect(suggestMax('0', 7, 7)).toBe('0');
    expect(suggestMax('0.1', 30, 7)).toBe('1'); expect(suggestMax('-2', 7, 7)).toBe('0');
  });
  it('gợi ý tính từ tổng bán, không từ số trung bình đã làm tròn: bán 10 trong 7 ngày, đủ 7 ngày ⇒ 10, không phải 11', () => {
    expect(suggestMax('10', 7, 7)).toBe('10');
    for (let total = 1; total <= 200; total++) for (const w of [1, 3, 7, 30]) for (const c of [1, 7, 14]) {
      const s = Number(suggestMax(String(total), w, c));
      expect(s * w >= total * c && (s - 1) * w < total * c, `${total}/${w}×${c} = ${s}`).toBe(true);
    }
  });
  it('cần nhập = định mức − tồn, thừa thì âm, chưa có định mức thì để trống', () => {
    expect([needQty('10', '4.5'), needQty('10', '12'), needQty('0', '-2'), needQty(null, '3')]).toEqual(['5.5', '-2', '2', null]);
    expect([sameQty('5', '5.0000'), sameQty('5', '5.0001')]).toEqual([true, false]);
  });
  it('bước theo trạng thái: sửa và huỷ khi chưa duyệt, duyệt khi đã gửi, gắn mã cả khi đã duyệt, phiếu huỷ không làm gì được', () => {
    const duoc = (s: MaxStatus) => (['edit', 'approve', 'cancel', 'link'] as MaxStep[]).filter((x) => maxStepBlocked(s, x) === null);
    expect([duoc('draft'), duoc('submitted'), duoc('approved'), duoc('cancelled')]).toEqual([['edit', 'cancel', 'link'], ['edit', 'approve', 'cancel', 'link'], ['link'], []]);
    expect(maxStepBlocked('approved', 'edit')).toContain('lập phiếu mới');
  });
});
