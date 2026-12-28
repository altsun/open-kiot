// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:16 PM Johnny Chu - Chu Hoàng Anh] L4-MENU-MOI — chấm "mới" ở mục và nhóm menu. Kỳ vọng theo open-pos@104b3075:includes/class-tgs-pos-header-menu.php:156-163.
import { describe, expect, it } from 'vitest';
import { hasNews, isNewPage, pageKey } from '../src/model/page-news';

const none = new Set<string>(), news = ['don-online', 'kiot.kho-qua'];
describe('L4-MENU-MOI mục mới ở menu', () => {
  it('mục có cờ mới đeo chấm tới khi đã mở; mục khác không; mở phần con hay có bộ lọc vẫn là màn đó', () => {
    expect(['#/don-online', '#/don-online?q=1', '#/kiot.kho-qua/list', 'kiot.kho-qua', '#/don-hang', '#/', ''].map((h) => isNewPage(h, none, news))).toEqual([true, true, true, true, false, false, false]);
    expect(isNewPage('#/don-online', new Set(['don-online']), news)).toBe(false);
    expect(pageKey('#/kiot.gia/detail/7?a=b')).toBe('kiot.gia');
  });

  it('nhóm đeo chấm khi có mục mới bên trong chưa mở; mục mới nằm ngoài nhóm thì không kéo theo nhóm', () => {
    expect(hasNews(none, ['kiot.gia', 'kiot.kho-qua'], news)).toBe(true);
    expect(hasNews(none, ['kiot.gia'], news)).toBe(false); // người này không thấy mục mới
    expect(hasNews(new Set(['kiot.kho-qua']), ['kiot.gia', 'kiot.kho-qua'], news)).toBe(false);
    expect([hasNews(none, undefined, news), hasNews(none, undefined, ['don-online'])]).toEqual([true, false]); // chưa mở nhóm lần nào
  });
});
