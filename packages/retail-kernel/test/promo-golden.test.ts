// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:36 PM Johnny Chu - Chu Hoàng Anh] L2-KM1 — chạy vector vàng khuyến mại do engine open-pos sinh ra (tests/golden/promo) qua kernel; so cả dòng chọn, tiền giảm, quà
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computePromotions, type PromoInput, type PromoProgram } from '../src/index.js';

const fx = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'tests', 'golden', 'promo', 'G-L06-khuyen-mai.json'), 'utf8'));
type Case = { input: Omit<PromoInput, 'lookups' | 'now' | 'branch'> & { stock: Record<string, string>; used: Record<string, { total: number; byCustomer: number }> }; expected: Record<string, unknown> };

function runCase({ stock, used, ...input }: Case['input']) {
  const units = fx.units as Record<string, Record<string, string>>;
  return computePromotions({
    ...input, now: fx.now, branch: fx.branch, orderType: fx.orderType,
    programs: input.programs.map((p): PromoProgram => ({ ...fx.programDefaults, name: p.code, ...p })),
    lookups: {
      unitRatio: (sku, unit) => (unit === undefined ? Object.values(units[sku] ?? {})[0] : units[sku]?.[unit]) ?? null,
      stock: (sku) => stock[sku],
      used: (id) => used[id] ?? { total: 0, byCustomer: 0 },
    },
  });
}
const sum = (xs: { amount: string }[]) => xs.reduce((t, x) => t + BigInt(x.amount), 0n).toString();

describe(`${fx.id} ${fx.title}`, () => {
  it.each((fx.cases as Case[]).map((c, i) => [i + 1, c] as const))('giỏ %i ra đúng số của POS', (_i, c) => {
    const out = runCase(c.input);
    const lines = Object.entries(out.lineDiscounts).sort(([a], [b]) => (a < b ? -1 : 1));
    expect({
      rows: out.rows.map((r) => r.key),
      selected: out.selected,
      couponErrors: Object.keys(out.couponErrors).sort(),
      applied: out.applied.map((a) => [a.programId, a.discount]).sort(),
      lineDiscounts: Object.fromEntries(lines.map(([k, v]) => [k, v.total])),
      gifts: out.gifts.map((g) => [g.key, g.qty, g.entitled, g.cut ?? '']),
    }).toEqual(c.expected);
    for (const [, v] of lines) expect(sum(v.programs)).toBe(v.total);
  });
});
