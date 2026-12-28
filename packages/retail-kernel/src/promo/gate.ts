// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:29 PM Johnny Chu - Chu Hoàng Anh] L2-KM1 — chương trình có đang chạy cho đơn này không: trạng thái, thời gian, cửa hàng, lịch thứ / giờ, điều kiện đầu chương trình, sinh nhật (open-pos promo/engine.ts:52-160)
import { amt, cmp } from './calc.js';
import type { PromoInput, PromoProgram } from './types.js';

type Now = PromoInput['now'];

export const isRunning = (p: PromoProgram, now: Now): boolean =>
  p.active && (p.startAt === null || p.startAt <= now.ms) && (p.endAt === null || p.endAt >= now.ms);

export const inBranch = (p: PromoProgram, branch: string): boolean => p.branches.length === 0 || p.branches.includes(branch);

/** Thứ trong tuần và khung giờ, hai đầu tính cả; giờ đầu lớn hơn giờ cuối là qua đêm. */
export function onSchedule(p: PromoProgram, now: Now): boolean {
  const { weekdays = [], timeStart = '', timeEnd = '' } = p.schedule ?? {};
  if (weekdays.length > 0 && !weekdays.includes(now.weekday)) return false;
  if (timeStart === '' || timeEnd === '') return true;
  return timeStart <= timeEnd ? now.time >= timeStart && now.time <= timeEnd : now.time >= timeStart || now.time <= timeEnd;
}

/** Chương trình tự áp đang chạy; mã giảm giá và ưu đãi theo hạng chỉ áp khi nhập mã. Ưu tiên nhỏ trước, cùng ưu tiên thì chương trình mới trước. */
export function runningPrograms(programs: readonly PromoProgram[], input: Pick<PromoInput, 'now' | 'branch'>): PromoProgram[] {
  return programs
    .filter((p) => isRunning(p, input.now) && p.autoApply && p.kind !== 'voucher' && p.kind !== 'member_tier' && inBranch(p, input.branch) && onSchedule(p, input.now))
    .sort((a, b) => a.priority - b.priority || cmp(b.id, a.id));
}

/** Tuần ISO chứa ngày, dạng số thứ tự ngày của thứ Năm tuần đó. */
function isoWeek(utcMs: number): number {
  const day = Math.floor(utcMs / 86_400_000);
  const weekday = ((day + 3) % 7 + 7) % 7; // 0 = thứ Hai
  return day - weekday + 3;
}

function birthdayMatches(mode: 'day' | 'week' | 'month', birthday: string | null | undefined, date: string): boolean {
  const b = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(birthday ?? '');
  if (!b) return false;
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const bMonth = Number(b[2]), bDay = Number(b[3]);
  if (mode === 'day') return month === bMonth && day === bDay;
  if (mode === 'month') return month === bMonth;
  // 29/02 ở năm không nhuận tính là 01/03
  return isoWeek(Date.UTC(year, month - 1, day)) === isoWeek(Date.UTC(year, bMonth - 1, bDay));
}

/** Loại đơn và kênh bán của chương trình. */
export function saleScope(p: PromoProgram, input: Pick<PromoInput, 'orderType' | 'channel'>): boolean {
  const { orderTypes = [], channels = [], channelKinds = [] } = p.conditions ?? {};
  if (orderTypes.length > 0 && input.orderType && !orderTypes.includes(input.orderType)) return false;
  if (channels.length > 0 && !channels.includes(input.channel?.code ?? '')) return false;
  if (channelKinds.length > 0 && !channelKinds.includes(input.channel?.kind ?? '')) return false;
  return true;
}
/** Khách đúng hạng của chương trình; khách lẻ không có hạng. */
export function tierOk(p: PromoProgram, input: Pick<PromoInput, 'customer'>): boolean {
  const tiers = p.conditions?.memberTiers ?? [];
  return tiers.length === 0 || tiers.includes(input.customer?.tier ?? '');
}
export function birthdayOk(p: PromoProgram, input: Pick<PromoInput, 'now' | 'customer'>): boolean {
  const birthday = p.conditions?.birthday;
  return !birthday || (!!input.customer && birthdayMatches(birthday, input.customer.birthday, input.now.date));
}

export function headerMatches(p: PromoProgram, input: Pick<PromoInput, 'now' | 'orderType' | 'customer' | 'channel'>, cartTotal: bigint): boolean {
  const floor = amt(p.conditions?.minOrderTotal ?? '0');
  return (floor <= 0n || cartTotal >= floor) && saleScope(p, input) && tierOk(p, input) && birthdayOk(p, input);
}
