// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:49 AM Johnny Chu - Chu Hoàng Anh] L2-DIEM-MAN — MODEL khai chương trình điểm: hợp đồng API, phiếu khai một chương trình. Luật nằm ở máy chủ (retail.loyalty-points); ở đây chỉ đọc số, đọc ngày và kiểm sớm ô không đọc được.
import { newId, type KeyedCall } from '../http';
import { readMoney, showMoney, type Fmt } from '../sale/money';

export const KINDS = ['amount', 'item', 'multiply', 'bonus', 'gift', 'voucher'] as const;
export type Kind = (typeof KINDS)[number];
export interface Reward {
  code: string; name: string; active: boolean; start_at: string | null; end_at: string | null; points: number; tier_points: Record<string, number>; min_tier: string; item_id: string; qty: number;
  discount_type: 'amount' | 'percent'; discount_value: string; max_discount: string; min_order: string; use_days: number;
}
export interface Policy {
  code: string; title: string; kind: Kind; active: boolean; priority: number; start_at: string | null; end_at: string | null; branches: string[]; min_order: string; max_points: number; keep_days: number;
  earn_rate: string; earn_unit: string; multiplier: string; items: { item_id: string; points: string }[]; levels: { min_amount: string; points: number }[]; rewards: Reward[];
}
export interface Tier { key: string; name: string; min_points: number; multiplier: string }
export interface Settings { earn: boolean; tier_multiplier: boolean; redeem: boolean; min_redeem: number; label: string }
export interface Content { settings: Settings; tiers: Tier[]; policies: Policy[] }
export interface Program { version: number; content: Content; updated_by: string; updated_at: string | null }

export const loyaltyApi = (call: KeyedCall) => {
  const get = (): Promise<Program> => call('kiot.loyalty.program-get', {}, { timeoutMs: 15_000 });
  return {
    get,
    /** Lưu rồi đọc lại: câu trả lời phát lại cho khoá cũ bị lõi che ô tên `key` thành "***", dùng thẳng thì hỏng mã hạng. */
    save: async (content: Content, base_version: number, key = newId()): Promise<Program> => { await call('kiot.loyalty.program-save', { ...content, base_version }, { key, timeoutMs: 20_000 }); return get(); },
  };
};
export type LoyaltyApi = ReturnType<typeof loyaltyApi>;
export type Bad = { bad: string };

/** Ô số nguyên không âm; trống = `blank`. null = không đọc được. */
export function whole(text: string, f: Fmt, max = 100_000_000, blank: number | null = 0): number | null {
  if (text.trim() === '') return blank;
  const v = readMoney(text, f), n = Number(v);
  return v === null || !Number.isInteger(n) || n > max ? null : n;
}
const money = (text: string, f: Fmt, blank: string | null = '0') => (text.trim() === '' ? blank : readMoney(text, f));
const many = (n: number, f: Fmt) => (n ? showMoney(String(n), f) : ''), blank0 = (v: string, f: Fmt) => (Number(v) === 0 ? '' : showMoney(v, f));

const VN = 7 * 3_600_000;
export const dayOf = (at: string | null) => (at ? new Date(Date.parse(at) + VN).toISOString().slice(0, 10) : '');
/** Ngày trên lịch của cửa hàng ⇒ thời điểm; ngày không đổi thì giữ đúng giờ đã lưu. */
export const instant = (day: string, was: string | null, end: boolean) => (!day ? null : day === dayOf(was) ? was : `${day}T${end ? '23:59:59' : '00:00:00'}+07:00`);

/** Số để nguyên chữ người dùng gõ tới lúc lưu. */
export interface RewardForm {
  id: string; code: string; name: string; active: boolean; from: string; to: string; points: string; tier_points: Record<string, string>; min_tier: string; item_id: string; qty: string;
  discount_type: 'amount' | 'percent'; discount_value: string; max_discount: string; min_order: string; use_days: string; was: Pick<Reward, 'start_at' | 'end_at'>;
}
export interface PolicyForm {
  code: string; title: string; kind: Kind; active: boolean; priority: string; from: string; to: string; branches: string; min_order: string; max_points: string; keep_days: string; earn_rate: string; earn_unit: string; multiplier: string;
  items: { item_id: string; points: string }[]; levels: { id: string; min_amount: string; points: string }[]; rewards: RewardForm[]; was: Pick<Policy, 'start_at' | 'end_at'>;
}
const NEVER = { start_at: null, end_at: null };
export const newReward = (): RewardForm => ({ id: newId(), code: '', name: '', active: true, from: '', to: '', points: '', tier_points: {}, min_tier: '', item_id: '', qty: '1', discount_type: 'amount', discount_value: '', max_discount: '', min_order: '', use_days: '', was: NEVER });
export const newLevel = () => ({ id: newId(), min_amount: '', points: '' });
export const newPolicy = (): PolicyForm => ({ code: '', title: '', kind: 'amount', active: true, priority: '100', from: '', to: '', branches: '', min_order: '', max_points: '', keep_days: '', earn_rate: '1', earn_unit: '1000', multiplier: '2', items: [], levels: [], rewards: [], was: NEVER });
export const policyForm = (p: Policy, f: Fmt): PolicyForm => ({
  code: p.code, title: p.title, kind: p.kind, active: p.active, priority: String(p.priority), from: dayOf(p.start_at), to: dayOf(p.end_at), branches: p.branches.join(', '), min_order: blank0(p.min_order, f), max_points: many(p.max_points, f), keep_days: many(p.keep_days, f),
  earn_rate: showMoney(p.earn_rate, f), earn_unit: showMoney(p.earn_unit, f), multiplier: showMoney(p.multiplier, f), was: { start_at: p.start_at, end_at: p.end_at },
  items: p.items.map((r) => ({ item_id: r.item_id, points: showMoney(r.points, f) })), levels: p.levels.map((r) => ({ id: newId(), min_amount: showMoney(r.min_amount, f), points: many(r.points, f) })),
  rewards: p.rewards.map((r) => ({ id: newId(), code: r.code, name: r.name, active: r.active, from: dayOf(r.start_at), to: dayOf(r.end_at), points: many(r.points, f), tier_points: Object.fromEntries(Object.entries(r.tier_points).map(([k, v]) => [k, showMoney(String(v), f)])), min_tier: r.min_tier,
    item_id: r.item_id, qty: String(r.qty), discount_type: r.discount_type, discount_value: blank0(r.discount_value, f), max_discount: blank0(r.max_discount, f), min_order: blank0(r.min_order, f), use_days: many(r.use_days, f), was: { start_at: r.start_at, end_at: r.end_at } })),
});

function rewardBody(r: RewardForm, f: Fmt): Reward | string {
  const { id: _id, from, to, was, ...rest } = r, points = whole(r.points, f), qty = whole(r.qty, f, 1000, 1), use_days = whole(r.use_days, f, 36500);
  const discount_value = money(r.discount_value, f), max_discount = money(r.max_discount, f), min_order = money(r.min_order, f), byTier: Record<string, number> = {};
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(r.code.trim())) return 'r_code';
  if (!r.name.trim()) return 'r_name';
  if (points === null) return 'r_points';
  for (const [k, v] of Object.entries(r.tier_points)) if (v.trim()) { const n = whole(v, f); if (n === null) return 'r_points'; byTier[k] = n; }
  if (qty === null || qty < 1) return 'r_qty';
  if (discount_value === null || max_discount === null) return 'r_value';
  if (min_order === null) return 'min';
  if (use_days === null) return 'days';
  return { ...rest, code: r.code.trim(), name: r.name.trim(), points, qty, use_days, discount_value, max_discount, min_order, tier_points: byTier, start_at: instant(from, was.start_at, false), end_at: instant(to, was.end_at, true) };
}

/** Ô đầu tiên không đọc được, hoặc chương trình để gửi; thiếu dòng, trùng mã, ngày ngược do máy chủ xét. */
export function policyBody(x: PolicyForm, f: Fmt): Bad | { policy: Policy } {
  const bad = (field: string) => ({ bad: field }), { from, to, was, ...rest } = x, priority = whole(x.priority, f, 100_000, 100), max_points = whole(x.max_points, f), keep_days = whole(x.keep_days, f, 36500);
  const min_order = money(x.min_order, f), earn_rate = money(x.earn_rate, f, null), earn_unit = money(x.earn_unit, f, null), multiplier = money(x.multiplier, f, null);
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(x.code.trim())) return bad('code');
  if (!x.title.trim()) return bad('title');
  if (priority === null) return bad('priority');
  if (min_order === null) return bad('min');
  if (max_points === null) return bad('max');
  if (keep_days === null) return bad('days');
  if (earn_rate === null || earn_unit === null || multiplier === null) return bad('rate');
  const items: Policy['items'] = [], levels: Policy['levels'] = [], rewards: Reward[] = [];
  for (const r of x.items) { const points = money(r.points, f, null); if (points === null) return bad('points'); items.push({ item_id: r.item_id, points }); }
  for (const r of x.levels) { const min = money(r.min_amount, f), points = whole(r.points, f); if (min === null || points === null) return bad('points'); levels.push({ min_amount: min, points }); }
  for (const r of x.rewards) { const b = rewardBody(r, f); if (typeof b === 'string') return bad(b); rewards.push(b); }
  return { policy: { ...rest, code: x.code.trim(), title: x.title.trim(), priority, min_order, max_points, keep_days, earn_rate, earn_unit, multiplier, items, levels: levels.sort((a, b) => Number(a.min_amount) - Number(b.min_amount)), rewards,
    branches: [...new Set(x.branches.split(/[\s,;]+/).filter(Boolean).map((b) => b.toUpperCase()))], start_at: instant(from, was.start_at, false), end_at: instant(to, was.end_at, true) } };
}
/** `was` = mã chương trình đang sửa; lập mới thì thêm cuối, trùng mã để máy chủ báo chứ không ghi đè. */
export const withPolicy = (c: Content, p: Policy, was: string | null): Content => ({ ...c, policies: was === null ? [...c.policies, p] : c.policies.map((x) => (x.code === was ? p : x)) });

export interface TierForm { id: string; key: string; name: string; min_points: string; multiplier: string }
export interface SettingsForm { earn: boolean; tier_multiplier: boolean; redeem: boolean; min_redeem: string; label: string; tiers: TierForm[] }
export const settingsForm = ({ settings: s, tiers }: Content, f: Fmt): SettingsForm => ({ ...s, min_redeem: many(s.min_redeem, f), tiers: tiers.map((t) => ({ id: newId(), key: t.key, name: t.name, min_points: showMoney(String(t.min_points), f), multiplier: showMoney(t.multiplier, f) })) });
export function settingsBody(x: SettingsForm, f: Fmt): Bad | Pick<Content, 'settings' | 'tiers'> {
  const { tiers: rows, ...s } = x, min_redeem = whole(x.min_redeem, f), tiers: Tier[] = [];
  if (!x.label.trim()) return { bad: 'label' };
  if (min_redeem === null) return { bad: 'redeem' };
  for (const r of rows) {
    const key = r.key.trim().toLowerCase(), min_points = whole(r.min_points, f), multiplier = money(r.multiplier, f, '1');
    if (!/^[a-z0-9_-]{1,50}$/.test(key) || !r.name.trim() || min_points === null || multiplier === null) return { bad: 'tier' };
    tiers.push({ key, name: r.name.trim(), min_points, multiplier });
  }
  return { settings: { ...s, label: x.label.trim(), min_redeem }, tiers: tiers.sort((a, b) => a.min_points - b.min_points) };
}
