// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:54 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — ghi một đơn lập lúc mất mạng. Khớp thì như đơn thường; lệch hoặc thiếu tồn thì ghi đúng số đã thu và chờ quản lý duyệt, chưa phát gì sang Kế toán (ADR-0007 bổ sung 28/12, NT-BH-077 S2).
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import { capabilitiesOf, normalizePhone, resolveBuyer, SaleRuleError, toScaled, WALK_IN, type Buyer, type Quote } from '@open-kiot/retail-kernel';
import { requireShift } from '../actions/ca.js';
import { checkBillZ } from '../ban-hang/bill-z.js';
import { cutoverAt, MANUAL_PROMO_ALL_KEY, switchOn } from '../ban-hang/cai-dat.js';
import { lockStock, takeStock } from '../ban-hang/ghi.js';
import { recordSale } from '../ban-hang/ghi-don.js';
import { addCustomer, buyerByCode } from '../ban-hang/ho-so-khach.js';
import { saleRuleError } from '../ban-hang/khach-va-quyen.js';
import { shopNow } from '../ban-hang/khuyen-mai.js';
import { newSaleKey } from '../ban-hang/lap-don.js';
import { assertCounterStaff, loadItemHeads, type QuayBan, type Tx } from '../ban-hang/nap.js';
import { sourceOfSale } from '../ban-hang/nguon-ban.js';
import { manualListed, mayManual } from '../cua-hang/nguoi-giam-tay.js';
import { chanLechTon } from '../doi-chieu-ton/luat.js';
import { closedAt } from '../khoa-so/chan.js';
import { canTru, khoQua } from '../kho-qua/kho.js';
import { checkWindow, windowOf } from '../khung-gio/luat.js';
import { minAt } from '../khung-gio/tong-toi-thieu.js';
import { nextSaleNo } from '../ma-phieu/cap-so.js';
import { chanQuaHoaDon } from '../ton-hoa-don/chan.js';
import { shiftAt } from './ca-luc-ban.js';
import { FUTURE_MINUTES, MAX_AGE_HOURS } from './dai-so.js';
import type { SubmitIn } from './khuon.js';
import { Reasons } from './ly-do.js';
import { assertAllowed, hold, knownItems, printedQuote, printedUses, settle } from './phieu-in.js';
import { compare, recompute } from './tinh-lai.js';

const MIN = 60_000;
export const bodyHash = ({ sent_at: _s, ...body }: SubmitIn): string => createHash('sha256').update(JSON.stringify(body)).digest('hex');

interface Range { quay_id: string; cashier: string; cashier_name: string; issued_at: Date; expires_at: Date; kho: string; branch: string; open: boolean }
async function rangeOf(tx: Tx, t: string, i: SubmitIn, at: Date, now: Date): Promise<Range> {
  const r = (await sql<Range>`SELECT d.quay_id::text, d.cashier, d.cashier_name, d.issued_at, d.expires_at, q.kho, q.chi_nhanh AS branch, q.cho_phep_ban AND q.archived_at IS NULL AS open
    FROM kiot_dai_so d JOIN kiot_quay q ON q.id = d.quay_id AND q.tenant_id = d.tenant_id WHERE d.tenant_id = ${t}::bigint AND d.id = ${i.range_id} AND q.code = ${i.cart.quay}`.execute(tx)).rows[0];
  if (!r) throw hold('OFFLINE_RANGE_UNKNOWN', 'Không có dải số này ở quầy', 404);
  if (at.getTime() > now.getTime() + FUTURE_MINUTES * MIN) throw Errors.conflict('Giờ lập đơn đi trước giờ máy chủ: chỉnh giờ máy tính rồi gửi lại', { code: 'OFFLINE_TIME_FUTURE', queue: 'retry', server_time: now.toISOString() });
  if (at.getTime() < now.getTime() - MAX_AGE_HOURS * 60 * MIN) throw hold('OFFLINE_TIME_TOO_OLD', `Đơn lập quá ${MAX_AGE_HOURS / 24} ngày: quản lý lập lại bằng tay`);
  if (at.getTime() < r.issued_at.getTime() - FUTURE_MINUTES * MIN) throw hold('OFFLINE_TIME_BEFORE_RANGE', 'Giờ lập đơn trước lúc cấp dải số');
  if (!r.kho) throw hold('QUAY_NO_KHO', `Quầy ${i.cart.quay} chưa khai kho xuất`);
  return r;
}

/** Khách của đơn. SĐT đã có khách thì gắn đúng khách đó; chưa có thì thêm khách mới, tên trống thì đặt theo SĐT. */
async function buyerFor(tx: Tx, t: string, c: SubmitIn['cart'], by: { id: string; name: string }): Promise<Buyer> {
  const phone = normalizePhone(c.partner_phone ?? ''), code = c.partner_code !== undefined && c.partner_code !== WALK_IN ? c.partner_code : phone;
  const known = code ? await buyerByCode(tx, t, code) : null;
  if (known) return { code: known.code, name: known.name, phone: known.phone };
  let b: Buyer;
  try { b = resolveBuyer({ name: c.partner_name?.trim() || (phone ? `Khách ${phone}` : ''), phone, debt: '0' }, null); } catch (e) {
    if (e instanceof SaleRuleError) throw hold(e.code, e.message);
    throw e;
  }
  if (b.code !== WALK_IN) await addCustomer(tx, t, b, by);
  return b;
}

const manual = (l: SubmitIn['cart']['lines'][number]) => l.is_gift === true || /[1-9]/.test(l.discount_gross ?? '0');
/** Các cửa của bán có mạng, xét theo giờ lập và người lập; không qua thì thành lý do chờ duyệt vì khách đã cầm hàng. */
async function gates(ctx: ActionContext, i: SubmitIn, r: Range, quay: QuayBan, at: Date, now: Date, why: Reasons): Promise<{ cutover: string; post: boolean }> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
  const soft = async (reason: Parameters<Reasons['add']>[0], f: () => unknown) => { try { await f(); } catch (e) { const x = saleRuleError(e); if (!(x instanceof AppError) || x.httpStatus >= 500) throw e; why.add(reason, x.message); } };
  if (Math.abs(Date.parse(i.sent_at) - now.getTime()) > FUTURE_MINUTES * MIN) why.add('CLOCK_SKEW', `Giờ máy bán lệch giờ máy chủ quá ${FUTURE_MINUTES} phút`);
  const { state } = await cutoverAt(tx as never, t, quay.id), cap = capabilitiesOf(state);
  if (!r.open) why.add('COUNTER_CLOSED', `Quầy ${quay.code} đã tắt bán`); else if (!cap.sell) why.add('COUNTER_CLOSED', `Quầy ${quay.code} đang ở trạng thái chuyển đổi "${state}"`);
  if (r.cashier !== ctx.actor.id) await soft('CASHIER_NO_RIGHT', () => assertCounterStaff(tx, t, quay.code, r.cashier));
  const hand = i.cart.lines.filter(manual);
  if (hand.some((l) => !l.manual_reason?.trim())) why.add('MANUAL_NO_RIGHT', 'Dòng giảm tay hoặc quà tay thiếu lý do');
  else if (hand.length && !(r.cashier === ctx.actor.id ? await mayManual(ctx) : (await manualListed(tx, t, r.cashier)) || (await switchOn(tx as never, t, MANUAL_PROMO_ALL_KEY)))) why.add('MANUAL_NO_RIGHT', 'Người lập đơn chưa được chọn để giảm tay, tặng quà');
  const hours = (await sql<{ open: string; close: string }>`SELECT open, close FROM kiot_khung_gio WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${quay.chiNhanh}`.execute(tx)).rows[0];
  await soft('SALE_RULE', () => checkWindow(windowOf(hours), at));
  const min = await minAt(ctx, quay.chiNhanh);
  if (toScaled(i.result.total, 2) < toScaled(String(min), 2)) why.add('SALE_RULE', `Tổng đơn dưới mức tối thiểu ${min}đ`);
  await soft('SALE_RULE', () => chanLechTon(ctx, quay));
  const book = await closedAt(tx, t, quay.chiNhanh, at);
  if (book) why.add('BOOK_CLOSED', book);
  return { cutover: state, post: cap.post };
}

/** Số phiếu đã in nếu còn thuộc đúng dải và chưa có đơn dùng; không thì cấp số mới. */
async function saleNoOf(ctx: ActionContext, i: SubmitIn, r: Range, quay: QuayBan, at: Date, date: string, why: Reasons): Promise<string> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
  if (i.sale_no !== null) {
    const ok = (await sql`SELECT 1 FROM kiot_dai_so_ma m WHERE tenant_id = ${t}::bigint AND code = ${i.sale_no} AND dai_so = ${i.range_id} FOR UPDATE`.execute(tx)).rows.length > 0 && at <= r.expires_at
      && (await sql`SELECT 1 FROM kiot_sale WHERE tenant_id = ${t}::bigint AND (sale_no = ${i.sale_no} OR printed_no = ${i.sale_no}) LIMIT 1`.execute(tx)).rows.length === 0;
    if (ok) return i.sale_no;
    why.add('SALE_NO_INVALID', `Số phiếu ${i.sale_no} không thuộc dải, đã dùng hoặc hết hạn`);
  }
  return nextSaleNo(ctx, quay, date);
}

/** Trừ tồn kể cả khi thiếu, vì hàng đã giao; thiếu thì chờ duyệt. */
async function takeAnyway(tx: Tx, t: string, quay: QuayBan, q: Quote, why: Reasons): Promise<void> {
  if (quay.qua?.loi && q.lines.some((l) => l.isGift)) why.add('SALE_RULE', `Kho quà không dùng được: ${quay.qua.loi}`);
  const sku = new Map(q.lines.map((l) => [l.itemId, l.sku]));
  for (const [kho, needs] of canTru(quay, q.lines)) {
    await lockStock(tx, t, kho, [...needs.keys()]);
    const { rows } = await sql<{ item_id: string; qty: string }>`SELECT item_id, qty_base::text AS qty FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND item_id = ANY(${[...needs.keys()]}::text[]) ORDER BY item_id`.execute(tx);
    for (const r of rows) if (toScaled(r.qty, 4) < toScaled(needs.get(r.item_id)!, 4)) why.add('STOCK_SHORT', 'Bán quá số tồn trên máy chủ', sku.get(r.item_id));
    await takeStock(tx, t, kho, needs, 'allow_negative');
  }
  try { await chanQuaHoaDon(tx, t, quay, q.lines); } catch (e) { if (!(e instanceof AppError)) throw e; why.add('STOCK_SHORT', e.message); }
}

/** Ghi đơn mới. Người gọi đã khoá khoá ý định và chắc là chưa có đơn. Trả mã chứng từ. */
export async function recordOffline(ctx: ActionContext, i: SubmitIn, hash: string): Promise<string> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, said = new Date(i.created_at), now = new Date(), why = new Reasons();
  const r = await rangeOf(tx, t, i, said, now), at = said > now ? now : said; // giờ máy nhanh vài phút: lấy giờ nhận, để đơn không rơi ra ngoài ca đang mở
  assertAllowed(i);
  const pay = settle(i), known = await knownItems(tx, t, i), skuOf = (id: string) => known.get(id)?.sku ?? id;
  const at0 = { id: r.quay_id, code: i.cart.quay, kho: r.kho, chiNhanh: r.branch }, quay: QuayBan = { ...at0, qua: await khoQua(tx, t, at0) };
  const printed = printedQuote(i, known, await loadItemHeads(tx, t, i.result.lines.map((l) => l.item_id), quay.kho, at));
  const ca = await shiftAt(tx, t, quay.id, at);
  if (!ca && (await requireShift(tx as never, t))) why.add('SHIFT_MISSING', 'Lúc lập đơn quầy không có ca nào mở');
  const { cutover, post } = await gates(ctx, i, r, quay, at, now, why);
  let source; try { source = await sourceOfSale(tx, t, i.cart.source); } catch (e) { if (!(e instanceof AppError)) throw e; why.add('SALE_RULE', e.message); source = await sourceOfSale(tx, t, undefined); }
  const again = await recompute(ctx, quay, i, at, source, why, skuOf);
  if (again) {
    compare(again, i.result, why, skuOf);
    try { await checkBillZ(tx, t, again.quote, new Set(i.cart.lines.filter((l) => l.bill_z).map((l) => l.line_key)), again.young); } catch (e) { const x = saleRuleError(e); if (!(x instanceof AppError)) throw e; why.add('SALE_RULE', x.message); }
  }
  // Khác ở bất kỳ con số nào thì ghi theo phiếu đã in; các lý do còn lại không đổi nội dung đơn.
  const asPrinted = !again || why.has('PRICE_MISMATCH', 'TOTAL_MISMATCH', 'TAX_MISMATCH', 'UNIT_MISMATCH', 'PROMO_VERSION_STALE', 'PROMO_MISMATCH', 'PROMO_QUOTA', 'ITEM_NOT_SELLABLE');
  const quote = asPrinted ? printed : again.quote, date = shopNow(at).date;
  await takeAnyway(tx, t, quay, quote, why);
  const saleNo = await saleNoOf(ctx, i, r, quay, at, date, why), buyer = await buyerFor(tx, t, i.cart, { id: r.cashier, name: r.cashier_name }), reasons = why.list(), pending = reasons.length > 0;
  const { out, event } = await recordSale(ctx, { key: newSaleKey(), saleNo, businessDate: date, quay, quote, promo: asPrinted ? null : again.promo, young: asPrinted ? new Set<string>() : again.young, redeem: null, vouchers: null, buyer, customer: buyer.code === WALK_IN ? undefined : buyer.code,
    note: i.cart.note ?? '', source, reasons: new Map(i.result.lines.map((l) => [l.line_key, l.manual_reason ?? i.cart.lines.find((c) => c.line_key === l.line_key)?.manual_reason ?? ''])), pay, payments: i.payments, ship: { payments: i.payments, parts: [] }, cutover, post, intentKey: i.intent_key,
    offline: { at, printedNo: i.printed_no, cashier: { id: r.cashier, name: r.cashier_name }, uses: asPrinted ? await printedUses(tx, t, i, printed) : null, hold: pending } });
  await sql`INSERT INTO kiot_don_mat_mang (tenant_id, sale_id, body_hash, dai_so, seq, bundle_version, created_at, sent_at, sent_by, sent_by_name, seller_unverified, recomputed_total, reasons, review_status, event, late_ca_id)
    SELECT tenant_id, id, ${hash}, ${i.range_id}, ${i.seq}, ${i.bundle_version}, ${at}, ${new Date(i.sent_at)}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)}, ${i.seller_unverified}, ${again?.quote.totals.total ?? null}::numeric,
           ${JSON.stringify(reasons)}::jsonb, ${pending ? 'pending' : ''}, ${JSON.stringify(event)}::jsonb, ${ca?.status === 'closed' ? ca.id : null}::bigint FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${out.sale_id}`.execute(tx);
  return out.sale_id;
}
