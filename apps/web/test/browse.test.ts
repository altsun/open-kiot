// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:56 PM Johnny Chu - Chu Hoàng Anh] L1-DUYET-NHOM — đổi nhóm, bộ lọc, mốc, trang và câu ghi chú của hộp duyệt hàng.
import { describe, expect, it } from 'vitest';
import { BEST_SELLING_DAYS, IDLE_DAYS } from '@open-kiot/retail-kernel';
import { browseNote, FIRST, lastPage, PERIODS, turn, type BrowseItem } from '../src/model/sale/browse';

describe('L1-DUYET-NHOM', () => {
  it('mở ra là hàng chiến lược của mọi nhóm; đổi nhóm, bộ lọc, mốc thì về trang 1; mỗi bộ lọc có mốc riêng, đúng mốc máy chủ biết', () => {
    expect(FIRST).toEqual({ group: '', filter: 'strategic', period: '', page: 1 });
    const trang3 = turn({ ...FIRST, filter: 'all' }, { page: 3 });
    expect([trang3.page, turn(trang3, { group: 'TA' })]).toEqual([3, { group: 'TA', filter: 'all', period: '', page: 1 }]);
    const chay = turn(trang3, { filter: 'best_selling' });
    expect(chay).toEqual({ group: '', filter: 'best_selling', period: 'today', page: 1 });
    expect(turn(turn(chay, { period: '7days' }), { page: 2 })).toEqual({ ...chay, period: '7days', page: 2 }); // sang trang giữ mốc
    expect([turn(chay, { filter: 'idle_stock' }).period, turn(chay, { filter: 'all' }).period]).toEqual(['idle3', '']);
    expect([PERIODS.best_selling, PERIODS.idle_stock]).toEqual([Object.keys(BEST_SELLING_DAYS), Object.keys(IDLE_DAYS)]);
  });
  it('số trang làm tròn lên, danh sách trống vẫn là một trang; ghi chú theo loại danh sách', () => {
    expect([0, 24, 25].map((total) => lastPage({ total, page: 1, per_page: 24, items: [] }))).toEqual([1, 1, 2]);
    const t = ((k: string, p: object = {}) => `${k}${JSON.stringify(p)}`) as never, it0 = {} as BrowseItem;
    expect([{ qty_sold: '16' }, { idle_days: 5 }, { idle_days: null }, {}].map((x) => browseNote({ ...it0, ...x }, t, {}))).toEqual(['bw_sold{"qty":"16"}', 'bw_idle{"n":5}', 'bw_never{}', '']);
  });
});
