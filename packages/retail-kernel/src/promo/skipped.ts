// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 04:14 AM Johnny Chu - Chu Hoàng Anh] L1-BANG-KM — vì sao một chương trình đang chạy không áp cho giỏ này (open-pos@104b3075:react/src/features/promotions/promoTable.ts:115). Chương trình của kênh, cửa hàng khác không nêu: không liên quan tới giỏ.
import { amt } from './calc.js';
import { bundleReasons } from './evaluate.js';
import { birthdayOk, inBranch, isRunning, onSchedule, saleScope, tierOk } from './gate.js';
import type { PromoInput, PromoLine, PromoProgram, SkippedProgram } from './types.js';

const dong = (v: string): string => v.replace(/\B(?=(\d{3})+$)/g, '.');

function reasonOf(p: PromoProgram, input: PromoInput, lines: readonly PromoLine[], cartTotal: bigint): string {
  if (!onSchedule(p, input.now)) return 'chưa tới ngày hoặc giờ áp dụng';
  if (!tierOk(p, input)) return input.customer ? 'khách chưa đúng hạng thành viên của chương trình' : 'cần chọn khách đúng hạng thành viên';
  if (!birthdayOk(p, input)) return input.customer ? 'không trúng dịp sinh nhật của khách' : 'cần chọn khách có ngày sinh';
  const floor = p.conditions?.minOrderTotal ?? '0';
  if (amt(floor) > 0n && cartTotal < amt(floor)) return `tổng đơn chưa đủ ${dong(floor.split('.')[0]!)}`;
  if (lines.length === 0) return 'các dòng hàng đều đã giảm tay hoặc là quà tay';
  return bundleReasons(p, input, lines, cartTotal).join('; ') || 'giỏ chưa đủ hàng của chương trình';
}

/** `done` = chương trình đã có dòng để chọn. Mã giảm giá không nằm ở đây: mã phải nhập mới biết. */
export function skippedPrograms(input: PromoInput, lines: readonly PromoLine[], cartTotal: bigint, done: ReadonlySet<string>): SkippedProgram[] {
  return input.programs
    .filter((p) => !done.has(p.id) && isRunning(p, input.now) && p.autoApply && p.kind !== 'voucher' && p.kind !== 'member_tier' && inBranch(p, input.branch) && saleScope(p, input))
    .sort((a, b) => a.priority - b.priority || (a.id < b.id ? 1 : -1))
    .map((p) => ({ programId: p.id, code: p.code, name: p.name, reason: reasonOf(p, input, lines, cartTotal) }));
}
