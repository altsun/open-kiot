// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — voucher của cửa hàng và của hãng trên đơn: tính trong báo giá, ghi trong giao dịch của đơn, trả lại khi huỷ, tự phát khi đơn hoàn tất, thu hồi khi trả hàng.
//   Theo open-ketoan@e387cf7f4:modules/voucher/api/{actions/order-quote,subscribers/pos-order,subscribers/pos-return}.ts; khác ở chỗ ghi ngay trong giao dịch của đơn, không qua hàng đợi, nên một mã không dùng được hai lần.
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { addDiscount, autoCampaigns, keepsVoucher, normalizePhone, planShopVouchers, qualifyingQty, shopVoucherBlock, voucherExpiry, type PaymentInput, type Quote, type QuoteLineInput, type ShopLine, type ShopVoucherBlock, type VoucherCampaign, type VoucherCode, type VoucherUse } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import { buyerByCode } from '../ban-hang/ho-so-khach.js';
import { customerCode } from '../ban-hang/khuyen-mai.js';
import type { Tx } from '../ban-hang/nap.js';
import { CAMPAIGN, logCode, revokeCode, toKernel, today, type CampaignRow } from './dot-phat.js';

export const VOUCHER_METHOD = 'VOUCHER';
export const vouchersIn = z.array(z.string().trim().min(3).max(64)).max(10);
const card = z.object({ code: z.string(), name: z.string(), issuer: z.string(), kind: z.string(), discount_type: z.string(), discount_value: z.string(), max_discount: z.string(), min_order: z.string(), expires_on: z.string().nullable() });
const used = z.object({ code: z.string(), name: z.string(), issuer: z.string(), amount: z.string() });
export const shopVouchersOut = z.object({
  /** Voucher khách đang có, kèm lý do nếu đơn này chưa dùng được (rỗng = dùng được). */
  owned: z.array(card.extend({ block: z.string(), message: z.string() })),
  used: z.array(used), errors: z.array(z.object({ code: z.string(), error: z.string(), message: z.string() })),
  /** Voucher hãng trả thay; `due` = số khách còn phải trả. */
  brand_paid: z.string(), due: z.string() });
export const saleVouchersOut = z.object({ used: z.array(used), issued: z.array(card) });

interface CodeRow { cid: string; vcode: string; vstatus: VoucherCode['status']; vphone: string; vpartner: string; vexpires: string | null; vused_in: string | null }
type Row = CodeRow & CampaignRow;
export interface VoucherPick { row: Row; campaign: VoucherCampaign }
const MA = sql`v.id::text AS cid, v.code AS vcode, v.status AS vstatus, v.phone AS vphone, v.partner_code AS vpartner, to_char(v.expires_on, 'YYYY-MM-DD') AS vexpires, (SELECT s.sale_no FROM kiot_sale s WHERE s.id = v.used_sale_id) AS vused_in`;
const pick = (row: Row): VoucherPick => ({ row, campaign: toKernel(row) });
const upper = (codes: readonly string[]) => [...new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))];

/** Khoá các mã theo thứ tự cố định. Đổi hàng gọi trước khi lập phiếu trả: mọi nơi đều khoá mã voucher rồi mới khoá kho. */
/** `issuedBy` = đơn sắp bị trả: khoá luôn các mã đơn đó đã phát, vì phiếu trả có thể thu hồi (khoá sau chương trình thì hai quầy chờ nhau). */
export async function lockVouchers(tx: Tx, t: string, codes: readonly string[], issuedBy: string | null = null): Promise<void> {
  const up = upper(codes);
  if (!up.length && issuedBy === null) return;
  await sql`SELECT id FROM kiot_point_voucher WHERE tenant_id = ${t}::bigint AND code = ANY(${up}::text[]) ORDER BY id FOR UPDATE`.execute(tx);
  await sql`SELECT id FROM kiot_voucher_code WHERE tenant_id = ${t}::bigint AND (code = ANY(${up}::text[]) OR issued_sale_id = ${issuedBy}::bigint) ORDER BY id FOR UPDATE`.execute(tx);
}

const vnd = (v: string) => Number(v).toLocaleString('vi-VN');
const day = (d: string | null) => (d ?? '').split('-').reverse().join('/');
/** Câu báo cho thu ngân: vì sao và làm gì tiếp. */
export const WHY: Record<ShopVoucherBlock, (code: string, p?: VoucherPick) => string> = {
  VOUCHER_NOT_FOUND: (c) => `Không có voucher ${c}: kiểm lại mã trên phiếu của khách`,
  VOUCHER_NOT_OWNER: (c) => `Voucher ${c} của khách khác: chọn đúng khách theo số điện thoại nhận voucher`,
  VOUCHER_USED: (c, p) => `Voucher ${c} đã dùng${p?.row.vused_in ? ` ở đơn ${p.row.vused_in}` : ''}: mỗi mã dùng một lần`,
  VOUCHER_REVOKED: (c) => `Voucher ${c} đã bị thu hồi hoặc đợt đã ngừng: bỏ mã này`,
  VOUCHER_NOT_STARTED: (c, p) => `Voucher ${c} dùng từ ngày ${day(p?.campaign.validFrom ?? null)}`,
  VOUCHER_EXPIRED: (c, p) => `Voucher ${c} đã hết hạn ngày ${day(p?.row.vexpires ?? null)}`,
  VOUCHER_BRANCH: (c) => `Voucher ${c} không dùng ở cửa hàng này`,
  VOUCHER_LIMIT: (c, p) => `Voucher ${c}: khách đã dùng đủ ${p?.campaign.perCustomer} mã của đợt này`,
  VOUCHER_MIN_ORDER: (c, p) => `Đơn chưa đạt ${vnd(p?.campaign.minOrder ?? '0')}đ sau khuyến mại để dùng voucher ${c}`,
  VOUCHER_NOT_APPLICABLE: (c) => `Voucher ${c}: đơn chưa có mặt hàng áp dụng`,
  VOUCHER_NO_ROOM: (c) => `Voucher ${c}: đơn không còn tiền để trừ, bỏ bớt voucher`,
  VOUCHER_NO_METHOD: (c) => `Voucher hãng ${c} chưa khai hình thức thanh toán: báo kế toán`,
};

export interface VoucherAsk { customer: string | undefined; phone: string; branch: string; codes: readonly string[]; /** Tổng đơn sau khuyến mại, trước mọi voucher. */ total: string }
export interface ShopPlan { picks: VoucherPick[]; uses: (VoucherUse & { pick: VoucherPick })[]; discounts: Map<string, string>; paid: string; errors: { code: string; error: string; message: string }[]; owned: { pick: VoucherPick; block: string; message: string }[]; customer: string; phone: string }

/** SĐT của khách trên đơn: theo hồ sơ nếu gửi mã khách, không thì số thu ngân nhập, sau cùng là chính mã khách (khách quầy có mã là SĐT; đổi hàng chỉ gửi mã). */
export async function phoneOf(tx: Tx, t: string, i: { partner_code?: string; partner_phone?: string }): Promise<string> {
  const phone = normalizePhone((i.partner_code === undefined ? null : await buyerByCode(tx, t, i.partner_code))?.phone || i.partner_phone || (i.partner_code ?? ''));
  return /^0\d{9}$/.test(phone) ? phone : '';
}

const usedBy = async (tx: Tx, t: string, campaign: string, who: readonly string[]) => (await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_voucher_code
  WHERE tenant_id = ${t}::bigint AND campaign_id = ${campaign}::bigint AND status = 'used' AND used_by = ANY(${who}::text[])`.execute(tx)).rows[0]!.n;

/** Tính voucher trên đơn đã áp khuyến mại và voucher đổi điểm. Không nhập mã và khách không có voucher nào ⇒ null. `lock` khi chốt đơn. */
export async function planVouchers(tx: Tx, t: string, ask: VoucherAsk, base: Quote, lock: boolean): Promise<ShopPlan | null> {
  const codes = upper(ask.codes), who = [ask.phone, ask.customer ?? ''].filter(Boolean), date = today();
  if (!who.length) return !codes.length ? null : { picks: [], uses: [], discounts: new Map(), paid: '0', owned: [], customer: '', phone: '', errors: codes.map((code) => ({ code, error: 'VOUCHER_NEED_CUSTOMER', message: `Voucher ${code}: phải chọn khách, nhập số điện thoại khách rồi áp lại mã` })) };
  if (lock) await lockVouchers(tx, t, codes);
  const typed = codes.length ? (await sql<Row>`SELECT ${MA}, ${CAMPAIGN} FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id AND c.tenant_id = v.tenant_id WHERE v.tenant_id = ${t}::bigint AND v.code = ANY(${codes}::text[])`.execute(tx)).rows : [];
  const mine = lock ? [] : (await sql<Row>`SELECT ${MA}, ${CAMPAIGN} FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id AND c.tenant_id = v.tenant_id
    WHERE v.tenant_id = ${t}::bigint AND v.status = 'active' AND c.status = 'active' AND (v.expires_on IS NULL OR v.expires_on >= ${date}::date) AND ((v.phone <> '' AND v.phone = ${ask.phone}) OR (v.partner_code <> '' AND v.partner_code = ${ask.customer ?? ''}))
    ORDER BY v.expires_on NULLS LAST, v.id LIMIT 50`.execute(tx)).rows;
  if (!codes.length && !mine.length) return null;
  const limited = [...new Set([...typed, ...mine].filter((r) => r.per_customer > 0).map((r) => r.id))].sort(), count = new Map<string, number>();
  for (const id of limited) {
    // hai quầy cùng bán cho một khách: đếm lượt dùng của đợt lần lượt
    if (lock) await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot-voucher:${t}:${id}:${who[0]}`}, 0))`.execute(tx);
    count.set(id, await usedBy(tx, t, id, who));
  }
  const lines: ShopLine[] = base.lines.filter((l) => !l.isGift).map((l) => ({ lineKey: l.lineKey, sku: l.sku, gross: l.gross, itemId: l.itemId, qtyBase: l.qtyBase })), byCode = new Map(typed.map((r) => [r.vcode, pick(r)]));
  const order = { customer: ask.customer ?? '', phone: ask.phone, branch: ask.branch, date, total: ask.total };
  const block = (p: VoucherPick, n: number) => shopVoucherBlock({ code: p.row.vcode, status: p.row.vstatus, phone: p.row.vphone, partnerCode: p.row.vpartner, expiresOn: p.row.vexpires, usedIn: p.row.vused_in ?? '' }, p.campaign, order, lines, n);
  const errors: ShopPlan['errors'] = [], picks: VoucherPick[] = [], fail = (code: string, error: ShopVoucherBlock) => errors.push({ code, error, message: WHY[error](code, byCode.get(code)) });
  for (const code of codes) {
    const p = byCode.get(code);
    if (!p) { fail(code, 'VOUCHER_NOT_FOUND'); continue; }
    const why = block(p, count.get(p.campaign.id) ?? 0);
    if (why) { fail(code, why); continue; }
    picks.push(p);
    if (p.campaign.perCustomer > 0) count.set(p.campaign.id, count.get(p.campaign.id)! + 1);
  }
  const plan = planShopVouchers(lines, picks.map((p) => ({ code: p.row.vcode, campaign: p.campaign })));
  for (const [code, e] of plan.errors) fail(code, e);
  const owned = mine.filter((r) => !codes.includes(r.vcode)).map((r) => { const p = pick(r), why = block(p, count.get(r.id) ?? 0); return { pick: p, block: why, message: why && WHY[why](r.vcode, p) }; });
  return { picks, uses: plan.uses.map((u) => ({ ...u, pick: byCode.get(u.code)! })), discounts: plan.discounts, paid: plan.paid, errors, owned, customer: ask.customer ?? '', phone: ask.phone };
}

export const withDiscounts = (lines: readonly QuoteLineInput[], p: ShopPlan): QuoteLineInput[] => lines.map((l) => { const s = p.discounts.get(l.lineKey); return s === undefined ? l : { ...l, discountGross: addDiscount(l.discountGross, s) }; });
export function assertVouchers(p: ShopPlan): void {
  const e = p.errors[0];
  if (e) throw Errors.conflict(e.message, { code: e.error, vouchers: p.errors });
}
/** Mỗi voucher hãng là một dòng thanh toán, mã voucher nằm ở tham chiếu. */
export const brandPayments = (p: ShopPlan | null): PaymentInput[] => (p?.uses ?? []).filter((u) => u.pick.campaign.issuer === 'brand').map((u) => ({ method: VOUCHER_METHOD, amount: money(u.amount), reference: u.code }));

/** Mã hình thức kế toán khai cho dòng voucher hãng, để chụp vào phiên bản chứng từ; dòng khác thì không có. */
export const ledgerMethodOf = (p: ShopPlan | null, x: PaymentInput): { ledger_method?: string } => { const u = x.method === VOUCHER_METHOD ? p?.uses.find((y) => y.pick.campaign.issuer === 'brand' && y.code === x.reference) : undefined; return u ? { ledger_method: u.paymentMethod } : {}; };

const cardOf = (r: Row) => ({ code: r.vcode, name: r.name, issuer: r.issuer, kind: r.kind, discount_type: r.discount_type, discount_value: money(r.discount_value), max_discount: money(r.max_discount), min_order: money(r.min_order), expires_on: r.vexpires });
export const viewVouchers = (p: ShopPlan, due: string): z.infer<typeof shopVouchersOut> => ({ owned: p.owned.map((o) => ({ ...cardOf(o.pick.row), block: o.block, message: o.message })),
  used: p.uses.map((u) => ({ code: u.code, name: u.pick.row.name, issuer: u.pick.campaign.issuer, amount: money(u.amount) })), errors: p.errors, brand_paid: money(p.paid), due });

const saleIdOf = async (tx: Tx, t: string, docRef: string) => (await sql<{ id: string }>`SELECT id::text FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${docRef}`.execute(tx)).rows[0]!.id;

/** Lập đơn: đánh dấu mã đã dùng (kể cả đơn chờ tiền QR, để mã không bị dùng ở đơn khác), chụp phần trừ vào đơn. */
export async function recordVouchers(tx: Tx, t: string, docRef: string, p: ShopPlan, by: string): Promise<void> {
  if (!p.uses.length) return;
  const saleId = await saleIdOf(tx, t, docRef);
  for (const u of p.uses) {
    const done = await sql`UPDATE kiot_voucher_code SET status = 'used', used_sale_id = ${saleId}::bigint, used_by = ${p.phone || p.customer}, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${u.pick.row.cid}::bigint AND status = 'active' RETURNING id`.execute(tx);
    if (!done.rows.length) {
      // [2026-12-27 07:35 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — đổi hàng: phiếu trả vừa thu hồi đúng mã khách định dùng
      const now = (await sql<{ s: string }>`SELECT status AS s FROM kiot_voucher_code WHERE tenant_id = ${t}::bigint AND id = ${u.pick.row.cid}::bigint`.execute(tx)).rows[0]?.s, why = now === 'revoked' ? 'VOUCHER_REVOKED' : 'VOUCHER_USED';
      throw Errors.conflict(WHY[why](u.code), { code: why });
    }
    await sql`INSERT INTO kiot_sale_voucher (tenant_id, sale_id, kind, code, name, amount, shares, campaign_id, payment_method)
      VALUES (${t}::bigint, ${saleId}::bigint, ${u.pick.campaign.issuer}, ${u.code}, ${u.pick.row.name}, ${u.amount}::numeric, ${JSON.stringify(Object.fromEntries(u.shares))}::jsonb, ${u.campaignId}::bigint, ${u.paymentMethod})`.execute(tx);
    await logCode(tx, t, { codeId: u.pick.row.cid, action: 'use', saleId, amount: u.amount, by });
  }
}

/** Huỷ đơn chờ tiền: mã đã dùng về còn dùng được. */
export async function releaseVouchers(tx: Tx, t: string, docRef: string, by: string): Promise<void> {
  const saleId = await saleIdOf(tx, t, docRef);
  const { rows } = await sql<{ id: string }>`UPDATE kiot_voucher_code SET status = 'active', used_sale_id = NULL, used_by = '', updated_at = now() WHERE tenant_id = ${t}::bigint AND used_sale_id = ${saleId}::bigint RETURNING id::text`.execute(tx);
  for (const r of rows) await logCode(tx, t, { codeId: r.id, action: 'release', saleId, note: 'Huỷ đơn chờ tiền', by });
}

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Mã suy từ đơn và đợt: cùng đơn luôn ra cùng mã. */
const autoCode = (docRef: string, campaign: string) => `L${[...createHash('sha256').update(`${docRef}|${campaign}`).digest().subarray(0, 9)].map((b) => ABC[b % 32]).join('')}`;
const BOUGHT = (t: string, saleId: string) => sql<ShopLine>`SELECT line_key AS "lineKey", sku, gross::text, item_id AS "itemId", qty_base::text AS "qtyBase" FROM kiot_sale_line WHERE tenant_id = ${t}::bigint AND sale_id = ${saleId}::bigint AND NOT is_gift`;

/** Đơn hoàn tất: phát voucher lần mua sau của các đợt tự phát cho khách có SĐT. */
export async function issueAuto(tx: Tx, t: string, docRef: string, by: string): Promise<void> {
  const s = (await sql<{ id: string; phone: string; code: string; branch: string; date: string }>`SELECT s.id::text, s.partner_phone AS phone, s.partner_code AS code, q.chi_nhanh AS branch, to_char(s.business_date, 'YYYY-MM-DD') AS date
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef} AND s.sale_status = 'confirmed'`.execute(tx)).rows[0];
  const phone = normalizePhone(s?.phone ?? '');
  if (!s || !/^0\d{9}$/.test(phone)) return;
  const all = (await sql<CampaignRow>`SELECT ${CAMPAIGN} FROM kiot_voucher_campaign c WHERE c.tenant_id = ${t}::bigint AND c.status = 'active' AND c.auto_rule IS NOT NULL ORDER BY c.id`.execute(tx)).rows;
  if (!all.length) return;
  const lines = (await BOUGHT(t, s.id).execute(tx)).rows, partner = customerCode({ partner_code: s.code }) ?? '';
  for (const c of autoCampaigns(all.map(toKernel), s, lines)) {
    const id = (await sql<{ id: string }>`INSERT INTO kiot_voucher_code (tenant_id, campaign_id, code, phone, partner_code, origin, expires_on, issued_sale_id, basis_qty)
      VALUES (${t}::bigint, ${c.id}::bigint, ${autoCode(docRef, c.id)}, ${phone}, ${partner}, 'auto', ${voucherExpiry(c, s.date)}::date, ${s.id}::bigint, ${qualifyingQty(c.autoRule!, lines)}::numeric) RETURNING id::text`.execute(tx)).rows[0]!.id;
    await logCode(tx, t, { codeId: id, action: 'issue', saleId: s.id, by });
  }
}

/** Trả hàng: mã tự phát của đơn mà chưa dùng thì thu hồi khi trả hết, hoặc khi hàng còn giữ dưới số lượng tối thiểu. Gọi trước khi khoá kho. */
export async function revokeForReturn(tx: Tx, t: string, r: { saleId: string; saleNo: string; returnNo: string; all: boolean; by: string }): Promise<void> {
  const codes = (await sql<{ id: string; basis: string; rule: NonNullable<CampaignRow['auto_rule']> | null }>`SELECT v.id::text, v.basis_qty::text AS basis, c.auto_rule AS rule FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id AND c.tenant_id = v.tenant_id
    WHERE v.tenant_id = ${t}::bigint AND v.issued_sale_id = ${r.saleId}::bigint AND v.status = 'active' ORDER BY v.id FOR UPDATE OF v`.execute(tx)).rows;
  if (!codes.length) return;
  const back = (await sql<{ itemId: string; qtyBase: string }>`SELECT l.item_id AS "itemId", l.qty_base::text AS "qtyBase" FROM kiot_return_line l JOIN kiot_return h ON h.id = l.return_id AND h.tenant_id = l.tenant_id
    WHERE h.tenant_id = ${t}::bigint AND h.sale_id = ${r.saleId}::bigint AND NOT l.is_gift`.execute(tx)).rows;
  for (const c of codes) if (r.all || (c.rule && !keepsVoucher(c.basis, qualifyingQty(c.rule, back), c.rule.min_qty))) await revokeCode(tx, t, c.id, `Trả hàng đơn ${r.saleNo} (phiếu ${r.returnNo})`, r.by, r.saleId);
}

/** Voucher đã dùng và đã phát ở một đơn, cho chốt đơn và xem đơn. */
export async function saleVouchers(tx: Tx, t: string, docRef: string): Promise<z.infer<typeof saleVouchersOut>> {
  const id = await saleIdOf(tx, t, docRef);
  const u = (await sql<z.infer<typeof used>>`SELECT code, name, kind AS issuer, amount::text FROM kiot_sale_voucher WHERE tenant_id = ${t}::bigint AND sale_id = ${id}::bigint AND kind IN ('shop', 'brand') ORDER BY id`.execute(tx)).rows;
  const i = (await sql<Row>`SELECT ${MA}, ${CAMPAIGN} FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id AND c.tenant_id = v.tenant_id WHERE v.tenant_id = ${t}::bigint AND v.issued_sale_id = ${id}::bigint ORDER BY v.id`.execute(tx)).rows;
  return { used: u.map((x) => ({ ...x, amount: money(x.amount) })), issued: i.map(cardOf) };
}

/** Tiền khách đã trả thật ở đơn: bỏ phần voucher hãng trả thay. */
export async function paidByCustomer(tx: Tx, t: string, saleId: string, paid: string): Promise<string> {
  return (await sql<{ v: string }>`SELECT (${paid}::numeric - coalesce(sum(amount), 0))::text AS v FROM kiot_sale_voucher WHERE tenant_id = ${t}::bigint AND sale_id = ${saleId}::bigint AND kind = 'brand'`.execute(tx)).rows[0]!.v;
}
