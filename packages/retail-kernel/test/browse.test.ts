// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 02:07 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — cây nhóm hàng ở màn bán và danh sách tồn lâu. Trường hợp theo open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-product.php:279-345,569-690.
import { expect, it } from 'vitest';
import { backDays, bestSellingPeriod, browseTree, idleItems, idlePeriod } from '../src/index.js';

const G = [{ code: 'SUA', name: 'Sữa', parent: null }, { code: 'BOT', name: 'Sữa bột', parent: 'SUA' }, { code: 'NUOC', name: 'Sữa nước', parent: 'SUA' }, { code: 'TA', name: 'Bỉm tã', parent: null }];
const N = new Map([['SUA', 1], ['BOT', 3], ['TA', 2]]);
const view = (shown: string[]) => browseTree(G, N, shown).map((n) => [n.code, n.parent, n.depth, n.count, n.total]);

it('số mặt hàng của nhóm cha gồm cả nhóm con, kèm số nằm đúng ở nhóm đó; nhóm không có hàng thì không hiện', () => {
  expect(view([])).toEqual([['TA', null, 0, 2, 2], ['SUA', null, 0, 1, 4], ['BOT', 'SUA', 1, 3, 3]]);
});
it('đã chọn nhóm hiện: chỉ còn nhóm đó và nhóm con; chọn riêng nhóm con thì nó đứng ở gốc; mã không còn thì bỏ qua', () => {
  expect(view(['SUA'])).toEqual([['SUA', null, 0, 1, 4], ['BOT', 'SUA', 1, 3, 3]]);
  expect(view(['BOT', 'DA-XOA'])).toEqual([['BOT', null, 0, 3, 3]]);
});
it('mốc ngày: lạ thì về mặc định; hai bộ mốc không lẫn nhau; lùi ngày qua tháng, năm', () => {
  expect([bestSellingPeriod('today'), bestSellingPeriod('idle3'), bestSellingPeriod(''), bestSellingPeriod('toString')]).toEqual(['today', '30days', '30days', '30days']);
  expect([idlePeriod('idle3'), idlePeriod('3days'), idlePeriod('')]).toEqual(['idle3', 'idle7', 'idle7']);
  expect([backDays('2026-12-28', 0), backDays('2027-01-02', 6)]).toEqual(['2026-12-28', '2026-12-27']);
});
it('tồn lâu: đủ đúng số ngày chưa tính, quá một ngày mới tính; đọng vốn nhiều đứng trước, bằng nhau thì chưa bán lần nào đứng trước; chưa có giá thì xuống cuối; hết tồn thì bỏ', () => {
  const x = (id: string, stock: string, price: string | null, lastSold: string | null) => ({ id, name: id, stock, price, lastSold });
  expect(idleItems([x('vua', '9', '100', '2026-12-21'), x('it', '1', '100', '2026-12-20'), x('nhieu', '2.5', '1000', '2026-12-20'), x('chua', '1', '100', null), x('kgia', '50', null, null), x('het', '0', '100', null)], '2026-12-28', 7))
    .toEqual([{ id: 'nhieu', idle_days: 8, stock_value: '2500' }, { id: 'chua', idle_days: null, stock_value: '100' }, { id: 'it', idle_days: 8, stock_value: '100' }, { id: 'kgia', idle_days: null, stock_value: '0' }]);
});
