// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:52 PM Johnny Chu - Chu Hoàng Anh] P5-GD — giao diện máy bán: đủ khoá của hệ cũ, chữ đọc được trên mọi bảng màu, khoá lạ về mặc định.
import { describe, expect, it } from 'vitest';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { saleT } from '../src/i18n/sale';
import type { ShopInfo } from '../src/model/print/shop';
import { themeAt, themeCss, THEMES, THEME_KEYS, type Theme } from '../src/model/settings/theme';
import { THEMES as SERVER } from '../../api/src/cua-hang/giao-dien';

const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((t, c, i) => t + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number]; return (x + 0.05) / (y + 0.05); };
const token = (n: string) => new RegExp(`--${n}:(#[0-9a-f]{6})`).exec(TOKENS_CSS)![1]!;

describe('P5-GD giao diện máy bán', () => {
  it('chín giao diện của hệ cũ, máy chủ và máy bán cùng danh sách, đều có tên và ghi chú ở hai thứ tiếng', () => {
    expect(THEME_KEYS).toEqual([...SERVER]);
    expect(THEME_KEYS).toHaveLength(9);
    for (const t of [saleT('vi'), saleT('en')]) for (const k of THEME_KEYS) for (const x of ['n', 'd']) expect(t(`th_${x}.${k}`)).not.toBe(`th_${x}.${k}`);
  });
  it('chữ thường, chữ xám, chữ màu nhấn và chữ trên nút đạt tương phản 4,5 ở mọi giao diện', () => {
    const [text, grey] = [token('foreground'), token('muted-foreground')], low: string[] = [];
    for (const k of THEME_KEYS) {
      const t: Theme | null = THEMES[k];
      if (!t) continue;
      for (const [a, b] of [[text, t.canvas], [text, t.card], [grey, t.canvas], [grey, t.card], [t.primary, t.card], [t.primary, t.weak], [t.primary, t.canvas], ['#ffffff', t.primary], ['#ffffff', t.dark]] as const) if (ratio(a, b) < 4.5) low.push(`${k} ${a} trên ${b}: ${ratio(a, b).toFixed(2)}`);
    }
    expect(low).toEqual([]);
  });
  it('theo chi nhánh của quầy; chưa đọc được, chưa chọn hay khoá lạ thì mặc định và không thêm màu nào', () => {
    const o = { name: '', phone: '', address: '', hours: '', website: '', logo: '' };
    const info: ShopInfo = { shop: o, branches: [{ branch: 'A', ...o, theme: 'noel' }, { branch: 'B', ...o, theme: '' }, { branch: 'C', ...o, theme: 'toString' }], counters: [['QA', 'A'], ['QB', 'B'], ['QC', 'C']].map(([code, branch]) => ({ code: code!, branch: branch! })) };
    expect(['QA', 'QB', 'QC', 'LA', null].map((q) => themeAt(info, q))).toEqual(['noel', 'mac_dinh', 'mac_dinh', 'mac_dinh', 'mac_dinh']);
    expect([themeAt(null, 'QA'), themeCss('mac_dinh')]).toEqual(['mac_dinh', '']);
    expect(themeCss('noel')).toContain('--primary:#1E6B3A');
  });
});
