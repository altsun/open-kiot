// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [[2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — đợt phát voucher và mã: khuôn nhận qua API, lưu đợt, phát mã theo SĐT / theo lô / nạp sẵn, thu hồi. Theo open-ketoan@e387cf7f4:modules/voucher/api/{domain/voucher,store}.ts.
import { randomInt } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { normalizePhone, voucherExpiry, type VoucherCampaign } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { ITEM } from '../khuyen-mai/luat.js';

const DEC = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Số dạng chuỗi, tối đa 2 số lẻ'), DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const BRANCH = z.array(z.string().regex(/^[A-Z0-9_.-]{1,20}$/)).max(500).default([]), ITEMS = z.array(ITEM).max(500);
export const campaignIn = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Mã đợt: chữ không dấu, số, _ . -'), name: z.string().trim().min(1).max(200),
  /** cash: trừ cả đơn · next_purchase: chỉ trừ vào các mặt hàng áp dụng. */
  kind: z.enum(['cash', 'next_purchase']),
  /** shop: chiết khấu của cửa hàng · brand: hãng trả thay, ghi thành một dòng thanh toán theo hình thức kế toán khai. */
  issuer: z.enum(['shop', 'brand']), brand_partner: z.string().trim().max(64).default(''), payment_method: z.string().trim().max(32).default(''),
  discount_type: z.enum(['amount', 'percent']).default('amount'), discount_value: DEC, max_discount: DEC.default('0'),
  item_ids: ITEMS.default([]), branches: BRANCH, min_order: DEC.default('0'),
  /** Mỗi khách dùng tối đa mấy mã của đợt; 0 = không giới hạn. */
  per_customer: z.number().int().min(0).max(1000).default(0),
  valid_from: DAY, valid_to: DAY.nullable().default(null), valid_days: z.number().int().min(0).max(3650).default(0),
  /** Có khai ⇒ tự phát cho khách khi đơn mua đủ số lượng các mặt hàng này. */
  auto_rule: z.object({ items: ITEMS.min(1), min_qty: DEC, branches: BRANCH }).nullable().default(null),
  note: z.string().trim().max(1000).default(''), status: z.enum(['active', 'stopped']).default('active'),
});
export type CampaignIn = z.infer<typeof campaignIn>;

export interface CampaignRow { id: string; code: string; name: string; kind: 'cash' | 'next_purchase'; issuer: 'shop' | 'brand'; brand_partner: string; payment_method: string; discount_type: 'amount' | 'percent'; discount_value: string; max_discount: string;
  item_ids: string[]; branches: string[]; min_order: string; per_customer: number; valid_from: string; valid_to: string | null; valid_days: number; auto_rule: NonNullable<CampaignIn['auto_rule']> | null; status: 'active' | 'stopped'; note: string }
export const CAMPAIGN = sql`c.id::text, c.code, c.name, c.kind, c.issuer, c.brand_partner, c.payment_method, c.discount_type, c.discount_value::text, c.max_discount::text, c.item_ids, c.branches, c.min_order::text, c.per_customer,
  to_char(c.valid_from, 'YYYY-MM-DD') AS valid_from, to_char(c.valid_to, 'YYYY-MM-DD') AS valid_to, c.valid_days, c.auto_rule, c.status, c.note`;
export const toKernel = (r: CampaignRow): VoucherCampaign => ({ id: r.id, name: r.name, status: r.status, issuer: r.issuer, paymentMethod: r.payment_method, kind: r.kind, items: r.item_ids, branches: r.branches, minOrder: r.min_order, perCustomer: r.per_customer,
  validFrom: r.valid_from, validTo: r.valid_to, validDays: r.valid_days, autoRule: r.auto_rule, type: r.discount_type, value: r.discount_value, max: r.max_discount });

export async function campaignById(tx: Tx, t: string, id: string, lock = false): Promise<CampaignRow> {
  const r = (await sql<CampaignRow>`SELECT ${CAMPAIGN} FROM kiot_voucher_campaign c WHERE c.tenant_id = ${t}::bigint AND c.id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đợt voucher ${id}`);
  return r;
}

function problems(c: CampaignIn): { field: string; message: string }[] {
  const f: { field: string; message: string }[] = [], bad = (field: string, message: string) => f.push({ field, message });
  if (Number(c.discount_value) <= 0) bad('discount_value', 'Mức giảm phải lớn hơn 0');
  if (c.discount_type === 'percent' && Number(c.discount_value) > 100) bad('discount_value', 'Phần trăm giảm tối đa 100');
  if (c.issuer === 'brand' && c.brand_partner === '') bad('brand_partner', 'Voucher hãng phải chọn hãng phát');
  if (c.issuer === 'brand' && c.payment_method === '') bad('payment_method', 'Voucher hãng phải có hình thức thanh toán kế toán đã khai');
  if (c.kind === 'next_purchase' && !c.item_ids.length) bad('item_ids', 'Voucher lần mua sau phải chọn mặt hàng áp dụng');
  if (c.valid_to !== null && c.valid_to < c.valid_from) bad('valid_to', 'Ngày hết hạn trước ngày bắt đầu');
  if (c.auto_rule && Number(c.auto_rule.min_qty) <= 0) bad('auto_rule.min_qty', 'Số lượng tối thiểu phải lớn hơn 0');
  return f;
}

/** Thêm hoặc sửa một đợt. Đợt đã phát mã thì mức giảm, phạm vi, người phát và đơn tối thiểu giữ nguyên; chỉ đổi tên, hạn, cửa hàng, giới hạn, ghi chú, trạng thái. */
export async function saveCampaign(ctx: ActionContext, id: string | undefined, input: CampaignIn): Promise<string> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, f = problems(input);
  if (f.length) throw Errors.validation(f[0]!.message, { code: 'VOUCHER_CAMPAIGN', findings: f });
  const c = { ...input, code: input.code.toUpperCase(), ...(input.issuer === 'shop' ? { brand_partner: '', payment_method: '' } : {}), max_discount: input.discount_type === 'percent' ? input.max_discount : '0', item_ids: input.kind === 'cash' ? [] : [...new Set(input.item_ids)].sort() };
  const ids = [...new Set([...c.item_ids, ...(c.auto_rule?.items ?? [])])];
  const found = new Set((await sql<{ id: string }>`SELECT id FROM cc_items WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[])`.execute(tx)).rows.map((r) => r.id)), missing = ids.filter((x) => !found.has(x));
  if (missing.length) throw Errors.validation('Có mặt hàng không nằm trong danh mục', { code: 'ITEM_UNKNOWN', items: missing });
  if (id !== undefined) {
    const cur = await campaignById(tx, t, id, true);
    const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_voucher_code WHERE tenant_id = ${t}::bigint AND campaign_id = ${id}::bigint`.execute(tx)).rows[0]!.n;
    const fixed = (x: CampaignRow | typeof c) => JSON.stringify([x.code, x.kind, x.issuer, x.brand_partner, x.payment_method, x.discount_type, Number(x.discount_value), Number(x.max_discount), Number(x.min_order), x.item_ids]);
    if (n > 0 && fixed(cur) !== fixed(c)) throw Errors.conflict(`Đợt ${cur.code} đã phát ${n} mã: không đổi mức giảm, phạm vi, người phát, đơn tối thiểu. Lập đợt mới`, { code: 'VOUCHER_CAMPAIGN_ISSUED', issued: n });
  }
  const { rows } = await sql<{ id: string }>`INSERT INTO kiot_voucher_campaign AS c (${id === undefined ? sql`` : sql`id,`} tenant_id, code, name, kind, issuer, brand_partner, payment_method, discount_type, discount_value, max_discount, item_ids, branches, min_order, per_customer,
      valid_from, valid_to, valid_days, auto_rule, status, note, created_by, created_by_name, updated_by)
    VALUES (${id === undefined ? sql`` : sql`${id}::bigint,`} ${t}::bigint, ${c.code}, ${c.name}, ${c.kind}, ${c.issuer}, ${c.brand_partner}, ${c.payment_method}, ${c.discount_type}, ${c.discount_value}::numeric, ${c.max_discount}::numeric, ${c.item_ids}::text[], ${c.branches}::text[],
      ${c.min_order}::numeric, ${c.per_customer}, ${c.valid_from}::date, ${c.valid_to}::date, ${c.valid_days}, ${c.auto_rule && JSON.stringify(c.auto_rule)}::jsonb, ${c.status}, ${c.note}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)}, ${ctx.actor.id})
    ${id === undefined ? sql`ON CONFLICT (tenant_id, code) DO NOTHING` : sql`ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, kind = EXCLUDED.kind, issuer = EXCLUDED.issuer, brand_partner = EXCLUDED.brand_partner, payment_method = EXCLUDED.payment_method,
      discount_type = EXCLUDED.discount_type, discount_value = EXCLUDED.discount_value, max_discount = EXCLUDED.max_discount, item_ids = EXCLUDED.item_ids, branches = EXCLUDED.branches, min_order = EXCLUDED.min_order, per_customer = EXCLUDED.per_customer,
      valid_from = EXCLUDED.valid_from, valid_to = EXCLUDED.valid_to, valid_days = EXCLUDED.valid_days, auto_rule = EXCLUDED.auto_rule, status = EXCLUDED.status, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = now()`} RETURNING c.id::text`.execute(tx);
  if (!rows[0]) throw Errors.conflict(`Mã đợt ${c.code} đã có`, { code: 'VOUCHER_CAMPAIGN_EXISTS' });
  return rows[0].id;
}

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // không có 0 O 1 I để khỏi đọc nhầm
const randomCode = (n: number) => Array.from({ length: n }, () => ABC[randomInt(ABC.length)]).join('');
export interface IssueRow { phone: string; code?: string }
export interface Skipped { row: number; code: string; phone: string; reason: 'BAD_PHONE' | 'BAD_CODE' | 'DUPLICATE' | 'EXISTS' }

/** Phát mã: sinh cho từng SĐT, sinh theo lô (SĐT rỗng) hoặc nạp mã có sẵn. Dòng hỏng bỏ qua và báo lại, dòng đúng vẫn phát. */
export async function issueCodes(ctx: ActionContext, id: string, origin: 'generate' | 'batch' | 'import', rows: readonly IssueRow[], prefix = 'V'): Promise<{ created: { code: string; phone: string }[]; skipped: Skipped[] }> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, c = await campaignById(tx, t, id, true), day = today();
  if (c.status !== 'active') throw Errors.conflict(`Đợt ${c.code} đã ngừng: mở lại rồi mới phát mã`, { code: 'VOUCHER_CAMPAIGN_STOPPED' });
  if (c.valid_to !== null && day > c.valid_to) throw Errors.conflict(`Đợt ${c.code} đã hết hạn ngày ${c.valid_to}`, { code: 'VOUCHER_CAMPAIGN_EXPIRED' });
  const expires = voucherExpiry(toKernel(c), day > c.valid_from ? day : c.valid_from), created: { code: string; phone: string }[] = [], skipped: Skipped[] = [], seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const phone = normalizePhone(r.phone), typed = (r.code ?? '').trim().toUpperCase(), skip = (reason: Skipped['reason']) => skipped.push({ row: i + 1, code: typed, phone: r.phone, reason });
    if (!/^0\d{9}$/.test(phone) && !(phone === '' && (origin === 'batch' || (origin === 'import' && r.phone.trim() === '')))) { skip('BAD_PHONE'); continue; }
    if (origin === 'import' && !/^[A-Z0-9_-]{3,64}$/.test(typed)) { skip('BAD_CODE'); continue; }
    if (origin === 'import' && seen.has(typed)) { skip('DUPLICATE'); continue; }
    seen.add(typed);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = origin === 'import' ? typed : `${prefix}${randomCode(9)}`;
      const ins = (await sql<{ id: string }>`INSERT INTO kiot_voucher_code (tenant_id, campaign_id, code, phone, origin, expires_on) VALUES (${t}::bigint, ${id}::bigint, ${code}, ${phone}, ${origin}, ${expires}::date)
        ON CONFLICT (tenant_id, code) DO NOTHING RETURNING id::text`.execute(tx)).rows[0];
      if (ins) { created.push({ code, phone }); await logCode(tx, t, { codeId: ins.id, action: 'issue', by: ctx.actor.id }); break; }
      if (origin === 'import') { skip('EXISTS'); break; }
    }
  }
  return { created, skipped };
}

export const logCode = (tx: Tx, t: string, e: { codeId: string; action: 'issue' | 'use' | 'release' | 'revoke'; saleId?: string; amount?: string; note?: string; by: string }) =>
  sql`INSERT INTO kiot_voucher_log (tenant_id, code_id, action, sale_id, amount, note, created_by) VALUES (${t}::bigint, ${e.codeId}::bigint, ${e.action}, ${e.saleId ?? null}::bigint, ${e.amount ?? null}::numeric, ${e.note ?? ''}, ${e.by})`.execute(tx);

/** Thu hồi mã chưa dùng. Trả false khi mã đã dùng hoặc đã thu hồi. */
export async function revokeCode(tx: Tx, t: string, codeId: string, reason: string, by: string, saleId?: string): Promise<boolean> {
  const { rows } = await sql`UPDATE kiot_voucher_code SET status = 'revoked', revoke_reason = ${reason}, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${codeId}::bigint AND status = 'active' RETURNING id`.execute(tx);
  if (rows.length) await logCode(tx, t, { codeId, action: 'revoke', note: reason, by, ...(saleId === undefined ? {} : { saleId }) });
  return rows.length > 0;
}
