// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 08:07 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-1 — luật thuần của báo cáo bán hàng. Trường hợp lấy từ open-pos@104b3075:react/src/features/reports/salesFacts.test.ts.
import { describe, expect, it } from 'vitest';
import { dailyRows, expandGroups, groupPath, groupTree, reportRangeProblem } from '../src/index.js';

const G = [{ code: 'SUA', name: 'Sữa', parent: null }, { code: 'BOT', name: 'Sữa bột', parent: 'SUA' }, { code: 'B10', name: 'Loại 10', parent: 'BOT' }, { code: 'B2', name: 'Loại 2', parent: 'BOT' }, { code: 'TA', name: 'Bỉm tã', parent: 'MAT' }], by = new Map(G.map((g) => [g.code, g]));

describe('khoảng ngày của báo cáo', () => {
  it('92 ngày tính cả hai đầu thì được, 93 ngày thì báo kèm số ngày; thiếu ngày, ngày không có thật, đến trước từ đều chặn', () => {
    expect([reportRangeProblem('2026-10-01', '2026-12-31'), reportRangeProblem('2026-12-27', '2026-12-27')]).toEqual([null, null]);
    expect(reportRangeProblem('2026-09-30', '2026-12-31')).toEqual({ code: 'RANGE_TOO_LONG', days: 93 });
    expect([reportRangeProblem('', '2026-12-31'), reportRangeProblem('2026-02-30', '2026-03-01'), reportRangeProblem('2026-12-02', '2026-12-01')].map((x) => x?.code)).toEqual(['RANGE_MISSING', 'RANGE_MISSING', 'RANGE_INVALID']);
  });
});
describe('cây nhóm hàng', () => {
  it('đường nhóm từ gốc xuống; mã lạ hiện chính mã; chưa phân nhóm là chuỗi rỗng; cha trỏ vòng không treo', () => {
    expect([groupPath('B2', by), groupPath('LA', by), groupPath('', by), groupPath('TA', by)]).toEqual(['Sữa / Sữa bột / Loại 2', 'LA', '', 'MAT / Bỉm tã']);
    const vong = new Map([['A', { code: 'A', name: 'a', parent: 'B' }], ['B', { code: 'B', name: 'b', parent: 'A' }]]);
    expect(groupPath('A', vong)).toBe('b / a'); expect(expandGroups(['A'], vong.values()).sort()).toEqual(['A', 'B']);
  });
  it('chọn cha lấy cả con cháu; cây xếp cha rồi con, cùng cấp theo tên có số, cha đã mất thì con lên gốc', () => {
    expect(expandGroups(['BOT'], G).sort()).toEqual(['B10', 'B2', 'BOT']);
    expect(groupTree(G).map((n) => [n.group.code, n.depth])).toEqual([['TA', 0], ['SUA', 0], ['BOT', 1], ['B2', 2], ['B10', 2]]);
  });
});
describe('doanh số theo ngày', () => {
  it('đủ mọi ngày kể cả ngày không bán; tỉ trọng trên doanh thu cả khoảng, làm tròn 2 số lẻ', () => {
    expect(dailyRows([{ date: '2026-12-02', qty: '3', revenue: '200000' }, { date: '2026-12-01', qty: '1', revenue: '100000' }], '2026-12-01', '2026-12-03')).toEqual([
      { date: '2026-12-01', qty: '1', revenue: '100000', share: '33.33' }, { date: '2026-12-02', qty: '3', revenue: '200000', share: '66.67' }, { date: '2026-12-03', qty: '0', revenue: '0', share: '0' }]);
  });
  it('trả hàng bằng bán thì tỉ trọng 0, không chia cho 0; ngày âm giữ dấu', () => {
    expect(dailyRows([{ date: '2026-12-01', qty: '1', revenue: '5' }, { date: '2026-12-02', qty: '-1', revenue: '-5' }], '2026-12-01', '2026-12-02').map((d) => d.share)).toEqual(['0', '0']);
    expect(dailyRows([{ date: '2026-12-01', qty: '4', revenue: '400' }, { date: '2026-12-02', qty: '-2', revenue: '-200' }], '2026-12-01', '2026-12-02').map((d) => d.share)).toEqual(['200', '-100']);
  });
});
