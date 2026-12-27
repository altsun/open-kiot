// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:57 PM Johnny Chu - Chu Hoàng Anh] L1-TAB — luật tab trang: không mở trùng, tối đa 10 tab, đóng thì sang tab liền kề, kéo thả không chen vào cụm ghim.
import { describe, expect, it } from 'vitest';
import { closeAll, closeTab, moveTab, pinned, SALE_TAB, TAB_MAX, tabKey, visit, type TabsState } from '../src/model/page-tabs';

const start: TabsState = { tabs: [pinned('#/chuyen-kho')], active: SALE_TAB };
const go = (s: TabsState, ...hashes: string[]) => hashes.reduce((x, h) => visit(x, h), s);
const keys = (s: TabsState) => s.tabs.map((t) => t.key);

describe('L1-TAB tab trang', () => {
  it('mỗi màn một tab: mở lại màn đã có thì chuyển sang tab cũ, giữ nguyên trang; địa chỉ trống là Bán hàng', () => {
    const s = go(start, '#/don-hang', '#/khach', '#/ban-hang', '#/don-hang');
    expect([keys(s), s.active]).toEqual([['chuyen-kho', 'don-hang', 'khach'], 'don-hang']);
    expect(s.tabs[1]).toMatchObject({ gen: 0, hash: '#/don-hang' });
    expect(['', '#/', '#/?x=1', '#/ban-hang?khach=1', '#/don-hang/7'].map(tabKey)).toEqual([SALE_TAB, SALE_TAB, SALE_TAB, SALE_TAB, 'don-hang']);
    expect(visit(s, '#/don-hang')).toBe(s);
  });
  it('từ màn khác tới đúng một đơn thì dựng lại trang; đi trong cùng màn thì không; trang chưa lưu thì không dựng lại', () => {
    const s = go(start, '#/don-hang', '#/khach');
    expect(visit(s, '#/don-hang/7').tabs[1]).toMatchObject({ gen: 1, hash: '#/don-hang/7' });
    expect(go(start, '#/don-hang', '#/don-hang/7').tabs[1]).toMatchObject({ gen: 0, hash: '#/don-hang/7' });
    expect(visit(s, '#/don-hang/7', new Set(['don-hang'])).tabs[1]).toMatchObject({ gen: 0 });
  });
  it('chạm trần 10 tab thì bỏ tab cũ nhất không ghim, không đang xem, không có thay đổi chưa lưu', () => {
    const s = go(start, ...Array.from({ length: TAB_MAX - 1 }, (_, i) => `#/m${i}`));
    expect(s.tabs).toHaveLength(10);
    expect(keys(visit(s, '#/moi'))).toEqual(['chuyen-kho', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'moi']);
    expect(keys(visit(s, '#/moi', new Set(['m0', 'm1'])))).not.toContain('m2');
    const first = { ...s, active: 'm0' };
    expect(keys(visit(first, '#/moi'))).not.toContain('m1');
    expect(keys(visit(first, '#/moi'))).toContain('m0');
  });
  it('đóng tab đang xem thì sang tab liền kề, hết thì về Bán hàng; tab ghim không đóng được; đóng tất cả giữ tab ghim', () => {
    const s = go(start, '#/a', '#/b', '#/c');
    expect(closeTab(s, 'c').active).toBe('b');
    expect(closeTab(s, 'a').active).toBe('c');
    expect(closeTab(s, 'chuyen-kho')).toBe(s);
    expect(closeTab({ tabs: visit({ tabs: [], active: SALE_TAB }, '#/a').tabs, active: 'a' }, 'a')).toEqual({ tabs: [], active: SALE_TAB });
    expect([keys(closeAll(s)), closeAll(s).active, closeAll(go(s, '#/chuyen-kho')).active]).toEqual([['chuyen-kho'], SALE_TAB, 'chuyen-kho']);
  });
  it('kéo thả đổi chỗ: tới đứng trước tab được thả vào; tab ghim đứng yên, thả lên cụm ghim hay Bán hàng thì đứng ngay sau cụm ghim', () => {
    const s = go(start, '#/a', '#/b', '#/c');
    expect(keys(moveTab(s, 'c', 'a'))).toEqual(['chuyen-kho', 'c', 'a', 'b']);
    expect(keys(moveTab(s, 'a', 'c'))).toEqual(['chuyen-kho', 'b', 'a', 'c']);
    for (const to of ['chuyen-kho', SALE_TAB]) expect(keys(moveTab(s, 'b', to))).toEqual(['chuyen-kho', 'b', 'a', 'c']);
    expect(moveTab(s, 'chuyen-kho', 'a')).toBe(s);
  });
});
