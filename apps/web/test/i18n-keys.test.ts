// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 05:22 PM Johnny Chu - Chu Hoàng Anh] GOP-CHU — các tệp chữ được rải chung một vùng: khoá trùng thì tệp sau đè tệp trước, màn khác hiện sai chữ mà không báo lỗi.
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../src/i18n/', import.meta.url);

describe('chữ trên màn', () => {
  it.each(['vi', 'en'])('không có khoá nào nằm ở hai tệp chữ (%s)', async (lang) => {
    const files = readdirSync(DIR).filter((f) => f.endsWith(`-${lang}.ts`)), owner = new Map<string, string>(), clash: string[] = [];
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const mod = (await import(new URL(f, DIR).href)) as Record<string, unknown>;
      for (const dict of Object.values(mod)) if (dict && typeof dict === 'object') for (const k of Object.keys(dict)) {
        if (owner.has(k)) clash.push(`${k}: ${owner.get(k)}, ${f}`);
        owner.set(k, f);
      }
    }
    expect(clash).toEqual([]);
  });
});
