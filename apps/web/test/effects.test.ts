// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-28 10:48 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — giao diện nào có hiệu ứng động, máy bật hay tắt.
import { describe, expect, it } from 'vitest';
import { effectOf, effectsOn } from '../src/model/settings/effects';
import { THEME_KEYS } from '../src/model/settings/theme';

describe('L2-HIEU-UNG', () => {
  it('chỉ Noel, Tết và Ngày Văn hoá có hiệu ứng', () => {
    expect(THEME_KEYS.filter((k) => effectOf(k) !== null).sort()).toEqual(['noel', 'tet_am_lich', 'van_hoa_viet_nam']);
  });
  it('chưa chọn thì bật, máy đặt giảm chuyển động thì tắt; đã chọn thì theo lựa chọn; chữ lạ coi như chưa chọn', () => {
    expect([effectsOn(null, false), effectsOn(null, true), effectsOn('tat', false), effectsOn('bat', true), effectsOn('x', true)]).toEqual([true, false, false, true, false]);
  });
});
