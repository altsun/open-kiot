// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:01 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-TAB — số việc đơn online dùng chung: một phản hồi của khách chỉ báo một lần; nút Xem mở đúng bộ lọc.
import { beforeEach, describe, expect, it } from 'vitest';
import { onlineCounts } from '../src/controller/online/counts';
import { isOnlineHash, onlineFeedbackHash, onlineFilterOf } from '../src/model/online/api';
import { tabKey } from '../src/model/page-tabs';

beforeEach(() => onlineCounts.clear());
describe('L2-ONLINE-TAB', () => {
  it('lần hỏi đầu không báo; tăng thì báo phần tăng một lần; giảm rồi tăng lại vẫn báo; đổi quầy thì tính lại từ đầu', () => {
    const put = (quay: string, feedback: number, todo = 1) => onlineCounts.put(quay, { todo, feedback });
    expect([put('A', 2), put('A', 2), put('A', 5), put('A', 5), put('A', 1), put('A', 2), put('B', 9), put('B', 10)]).toEqual([0, 0, 3, 0, 0, 1, 0, 1]);
  });
  it('chỉ gọi người nghe khi số đổi', () => {
    let n = 0; const off = onlineCounts.subscribe(() => { n++; });
    onlineCounts.put('A', { todo: 1, feedback: 0 }); onlineCounts.put('A', { todo: 1, feedback: 0 }); onlineCounts.put('A', { todo: 2, feedback: 0 });
    expect([n, onlineCounts.now()]).toEqual([2, { quay: 'A', todo: 2, feedback: 0 }]);
    onlineCounts.clear(); onlineCounts.clear(); off(); onlineCounts.put('A', { todo: 3, feedback: 0 });
    expect(n).toBe(3);
  });
  it('địa chỉ của nút Xem: vẫn là màn Đơn online, mở bộ lọc phản hồi, mỗi lần bấm một địa chỉ; bộ lọc lạ thì về Đang làm', () => {
    const h = onlineFeedbackHash(1);
    expect([isOnlineHash(h), tabKey(h), onlineFilterOf(h), h === onlineFeedbackHash(2), onlineFilterOf('#/don-online'), onlineFilterOf('#/don-online?loc=la')]).toEqual([true, 'don-online', 'feedback', false, 'open', 'open']);
  });
});
