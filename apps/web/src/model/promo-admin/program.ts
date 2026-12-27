// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:25 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — MODEL chương trình khuyến mại: hợp đồng API, phiếu khai điều kiện, hạn mức. Trường màn chưa cho sửa (loại đơn, mức riêng từng cửa hàng) giữ nguyên khi lưu.
import { newId, type KeyedCall } from '../http';
import { dayOf, instant, whole } from '../loyalty/program';
import { readMoney, showMoney, showQty, type Fmt } from '../sale/money';
import { dec4, newRule, ruleBody, ruleForm, RULES_OF, type PromoKind, type Rule, type RuleForm } from './rules';

export const FIELDS = ['phone', 'name', 'address', 'tax_code', 'email', 'birthday'] as const;
export type Need = (typeof FIELDS)[number];
interface Limit { total?: string; per_shop?: string; shops?: Record<string, string> }
export interface Options {
  weekdays?: number[]; time_start?: string; time_end?: string; birthday?: 'day' | 'week' | 'month'; order_types?: string[]; channels?: string[]; channel_kinds?: ('online' | 'offline')[]; require_customer?: Need[];
  min_order_total?: string; scope_items?: string[]; gift_pool?: { shared: boolean; key: string }; legal_cap_pct?: string | null; limits?: { gift?: Limit; discount_qty?: Limit; budget?: string };
}
export interface PromoBody { code: string; name: string; kind: PromoKind; active: boolean; auto_apply: boolean; priority: number; start_at: string | null; end_at: string | null; branches: string[]; allow_stack: boolean; options: Options; rules: Rule[] }
export interface Promo extends PromoBody { id: string; version: number; archived: boolean; used_total: number; used_gift_qty: string; used_discount_qty: string; used_discount: string; budget_level: '' | 'near' | 'over' }

const READ = { timeoutMs: 15_000 };
export type ListStatus = 'all' | 'active' | 'inactive' | 'archived';
export const promoAdminApi = (call: KeyedCall) => ({
  list: (q: string, status: ListStatus): Promise<{ items: Promo[]; next: string | null }> => call('kiot.promo.list', { q, status, limit: 200 }, READ),
  save: (body: PromoBody, was: Promo | null, key: string): Promise<Promo> => call('kiot.promo.save', { ...body, ...(was ? { id: was.id, version: was.version } : {}) }, { key, timeoutMs: 20_000 }),
  archive: (id: string): Promise<Promo> => call('kiot.promo.archive', { id }, { key: newId(), timeoutMs: 20_000 }),
});
export type PromoAdminApi = ReturnType<typeof promoAdminApi>;
export const bodyOf = ({ code, name, kind, active, auto_apply, priority, start_at, end_at, branches, allow_stack, options, rules }: Promo): PromoBody => ({ code, name, kind, active, auto_apply, priority, start_at, end_at, branches, allow_stack, options, rules });

export interface PromoForm {
  code: string; name: string; kind: PromoKind; active: boolean; auto_apply: boolean; allow_stack: boolean; priority: string; from: string; to: string; branches: string; rules: RuleForm[];
  weekdays: number[]; time_start: string; time_end: string; birthday: '' | 'day' | 'week' | 'month'; channels: string[]; channel_kinds: ('online' | 'offline')[]; require_customer: Need[]; min_order_total: string; scope_items: string[];
  pool: '' | 'own' | 'shared'; pool_key: string; cap: '' | 'none' | 'pct'; cap_pct: string; gift_total: string; gift_shop: string; qty_total: string; qty_shop: string; budget: string;
}
export const newPromo = (): PromoForm => ({ code: '', name: '', kind: 'percent', active: true, auto_apply: true, allow_stack: false, priority: '100', from: '', to: '', branches: '', rules: [newRule('percent')], weekdays: [], time_start: '', time_end: '', birthday: '', channels: [], channel_kinds: [],
  require_customer: [], min_order_total: '', scope_items: [], pool: '', pool_key: '', cap: '', cap_pct: '', gift_total: '', gift_shop: '', qty_total: '', qty_shop: '', budget: '' });
export function promoForm(p: Promo, f: Fmt): PromoForm {
  const o = p.options, l = o.limits ?? {}, q = (v: string | undefined) => (v === undefined ? '' : showQty(v, f)), m = (v: string | undefined) => (v === undefined ? '' : showMoney(v, f));
  return { ...newPromo(), code: p.code, name: p.name, kind: p.kind, active: p.active, auto_apply: p.auto_apply, allow_stack: p.allow_stack, priority: String(p.priority), from: dayOf(p.start_at), to: dayOf(p.end_at), branches: p.branches.join(', '), rules: p.rules.map((r) => ruleForm(r, f)),
    weekdays: o.weekdays ?? [], time_start: o.time_start ?? '', time_end: o.time_end ?? '', birthday: o.birthday ?? '', channels: o.channels ?? [], channel_kinds: o.channel_kinds ?? [], require_customer: o.require_customer ?? [], min_order_total: m(o.min_order_total), scope_items: o.scope_items ?? [],
    pool: o.gift_pool ? (o.gift_pool.shared ? 'shared' : 'own') : '', pool_key: o.gift_pool?.key ?? '', cap: o.legal_cap_pct === undefined ? '' : o.legal_cap_pct === null ? 'none' : 'pct', cap_pct: q(o.legal_cap_pct ?? undefined),
    gift_total: q(l.gift?.total), gift_shop: q(l.gift?.per_shop), qty_total: q(l.discount_qty?.total), qty_shop: q(l.discount_qty?.per_shop), budget: m(l.budget) };
}
/** Đổi loại thì bỏ luật loại cũ, đưa sẵn một luật trống của loại mới. */
export const withKind = (x: PromoForm, kind: PromoKind): PromoForm => { const keep = x.rules.filter((r) => RULES_OF[kind].includes(r.type)); return { ...x, kind, rules: keep.length ? keep : [newRule(RULES_OF[kind][0]!)] }; };

/** Ô đầu tiên phải sửa (`n` = luật thứ mấy), hoặc nội dung để gửi. */
export function promoBody(x: PromoForm, f: Fmt, was: Promo | null): { bad: string; n?: number } | { body: PromoBody } {
  const old = was?.options ?? {}, priority = whole(x.priority, f, 100_000, 100), floor = x.min_order_total.trim() ? readMoney(x.min_order_total, f) : undefined, budget = x.budget.trim() ? readMoney(x.budget, f) : undefined;
  const lim = [x.gift_total, x.gift_shop, x.qty_total, x.qty_shop].map((v) => (v.trim() ? dec4(v, f) : undefined)), cap = x.cap === '' ? undefined : x.cap === 'none' ? null : dec4(x.cap_pct, f);
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(x.code.trim())) return { bad: 'code' };
  if (!x.name.trim()) return { bad: 'name' };
  if (priority === null) return { bad: 'priority' };
  if ((x.time_start === '') !== (x.time_end === '')) return { bad: 'time' };
  if (floor === null) return { bad: 'min_order' };
  if (x.pool && !x.pool_key.trim()) return { bad: 'pool' };
  if (x.cap === 'pct' && (typeof cap !== 'string' || !(Number(cap) > 0) || Number(cap) > 100)) return { bad: 'cap' };
  if (budget === null || lim.includes(null)) return { bad: 'limit' };
  if (!x.rules.length) return { bad: 'rules' };
  const rules: Rule[] = [];
  for (const [i, r] of x.rules.entries()) { const b = ruleBody(r, f); if ('bad' in b) return { bad: `r_${b.bad}`, n: i + 1 }; rules.push(b.rule); }
  const some = <T>(xs: T[]) => (xs.length ? xs : undefined), clean = <T extends object>(o: T): T | undefined => { const e = Object.entries(o).filter(([, v]) => v !== undefined); return e.length ? (Object.fromEntries(e) as T) : undefined; };
  const part = (total: string | null | undefined, per_shop: string | null | undefined, before: Limit | undefined) => clean<Limit>({ total: total ?? undefined, per_shop: per_shop ?? undefined, shops: before?.shops });
  const options = clean<Options>({ weekdays: some([...x.weekdays].sort()), time_start: x.time_start || undefined, time_end: x.time_end || undefined, birthday: x.birthday || undefined, order_types: old.order_types, channels: some(x.channels), channel_kinds: some(x.channel_kinds), require_customer: some(x.require_customer),
    min_order_total: floor, scope_items: some(x.scope_items), gift_pool: x.pool ? { shared: x.pool === 'shared', key: x.pool_key.trim() } : undefined, legal_cap_pct: cap,
    limits: clean({ gift: part(lim[0], lim[1], old.limits?.gift), discount_qty: part(lim[2], lim[3], old.limits?.discount_qty), budget }) }) ?? {};
  return { body: { code: x.code.trim(), name: x.name.trim(), kind: x.kind, active: x.active, auto_apply: x.auto_apply, priority, allow_stack: x.allow_stack, start_at: instant(x.from, was?.start_at ?? null, false), end_at: instant(x.to, was?.end_at ?? null, true),
    branches: [...new Set(x.branches.split(/[\s,;]+/).filter(Boolean).map((b) => b.toUpperCase()))], options, rules } };
}
