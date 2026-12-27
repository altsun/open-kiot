// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — khung giờ bán khớp từng phút với mã PHP của hệ cũ.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SALE_WINDOW, inSaleWindow, normTime } from '../src/index.js';

const golden = JSON.parse(readFileSync(join(__dirname, '../../../tests/golden/khung-gio/G-L08-khung-gio-ban.json'), 'utf8')) as { windows: { open: string; close: string; inside: [string, string][] }[]; times: [string, string][] };
const minutes = Array.from({ length: 1440 }, (_, m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

describe('P5-KG khung giờ bán', () => {
  it('từng phút trong ngày của 6 khung (thường, qua đêm, cả ngày, một phút) khớp hệ cũ', () => {
    expect(golden.windows).toHaveLength(6);
    for (const w of golden.windows) expect(minutes.filter((t) => inSaleWindow(t, w))).toEqual(minutes.filter((t) => w.inside.some(([a, b]) => t >= a && t <= b)));
  });
  it('chuẩn hoá giờ cấu hình: giờ quá 23 hoặc phút quá 59 là sai', () => {
    expect(golden.times.map(([raw]) => normTime(raw))).toEqual(golden.times.map(([, want]) => want));
  });
  it('mặc định 06:30 tới 22:15: đúng 06:30 bán được, đúng 22:15 thì hết giờ', () => {
    expect(DEFAULT_SALE_WINDOW).toEqual({ open: '06:30', close: '22:15' });
    expect(['06:29', '06:30', '22:14', '22:15'].map((t) => inSaleWindow(t, DEFAULT_SALE_WINDOW))).toEqual([false, true, true, false]);
  });
});
