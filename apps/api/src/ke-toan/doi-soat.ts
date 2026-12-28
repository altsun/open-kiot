// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:23 PM Johnny Chu - Chu Hoàng Anh] P4-4 — đối soát một ngày bán: từng chứng từ Kiot so với Kế toán theo docKey. Chỉ đọc, không sửa bên nào.
//   posted và pending luôn tách riêng: chờ ghi sổ chưa phải đã ghi sổ (open-ketoan sales.pos-store-day-realtime R09).
import { sql } from 'kysely';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { COUNT_PREFIX, ISSUE_PREFIX } from './dieu-chinh-kho.js';
import { SHIFT_CASH_PREFIX } from './lech-ket.js';
import { DEBT_RECEIPT_PREFIX, RECEIPT_PREFIX } from './nap-chung-tu.js';
import { SHIP_JOURNAL_PREFIX, SHIP_RECEIPT_PREFIX } from './tien-ship.js';
import type { AccountingPort, LedgerDayRow } from './port.js';

export const DAY_RESULTS = ['posted', 'waiting_approval', 'not_sent', 'held', 'not_queued', 'amount_differs', 'missing_in_ledger', 'ledger_error', 'cancelled_in_ledger', 'voided', 'cancel_waiting', 'only_in_ledger'] as const;
export type DayResult = (typeof DAY_RESULTS)[number];
/** Kết quả không cần ai xử lý: đã ghi sổ, chờ duyệt, giữ lại theo cắt chuyển, đơn huỷ không còn ở sổ. */
const FINE: ReadonlySet<DayResult> = new Set(['posted', 'waiting_approval', 'held', 'voided']);

export interface KiotDoc { doc_ref: string; doc_no: string; total: string; ledger: 'post' | 'hold' | null; sent: boolean; /** Đơn chờ tiền đã huỷ: không tính vào doanh thu. */ voided?: boolean }
export interface DayLine { doc_ref: string; doc_no: string; result: DayResult; kiot_total: string | null; ledger_total: string | null }
export interface DayReport { date: string; ok: boolean; counts: Record<DayResult, number>; sale_total: string; return_total: string; posted_sale_total: string; posted_return_total: string; /** Phiếu thu: tiền QR về sau lúc bán (theo ngày tiền về), thu nợ khách và tiền ship thu hộ. */ receipt_total: string; posted_receipt_total: string; /** Phiếu chuyển tiền lập trong ngày (phiếu kho không có tiền). */ transfer_total: string; posted_transfer_total: string; differences: DayLine[] }

const kindOf = (ref: string) => (ref.startsWith('kiot.return:') ? 'ret' : ref.startsWith(SHIP_JOURNAL_PREFIX) || ref.startsWith(SHIFT_CASH_PREFIX) ? 'journal' : ref.startsWith(SHIP_RECEIPT_PREFIX) || ref.startsWith(RECEIPT_PREFIX) || ref.startsWith(DEBT_RECEIPT_PREFIX) ? 'receipt' : ref.startsWith('kiot.cash-transfer:') || ref.startsWith('kiot.transfer:') || ref.startsWith(ISSUE_PREFIX) || ref.startsWith(COUNT_PREFIX) ? 'transfer' : 'sale');

/** Thuần: ghép hai danh sách của cùng một ngày. */
export function compareDay(date: string, kiot: readonly KiotDoc[], ledger: readonly LedgerDayRow[]): DayReport {
  const theirs = new Map(ledger.map((l) => [l.docKey, l]));
  const counts = Object.fromEntries(DAY_RESULTS.map((r) => [r, 0])) as Record<DayResult, number>;
  const sums = { sale: 0n, ret: 0n, receipt: 0n, transfer: 0n, /** Chuyển tiền ship sang tiền giữ hộ (cùng khoản tiền với phiếu thu) và chênh lệch két: không cộng vào tổng nào. */ journal: 0n }, posted = { ...sums };
  const differences: DayLine[] = [];
  const add = (l: DayLine) => { counts[l.result]++; if (!FINE.has(l.result)) differences.push(l); };
  for (const k of kiot) {
    const t = theirs.get(k.doc_ref), mine = toScaled(k.total, SCALE.money), kind = kindOf(k.doc_ref);
    theirs.delete(k.doc_ref);
    if (!k.voided) sums[kind] += mine;
    const line = (result: DayResult): DayLine => ({ doc_ref: k.doc_ref, doc_no: k.doc_no, result, kiot_total: fromScaled(mine, SCALE.money), ledger_total: t ? fromScaled(toScaled(t.total, SCALE.money), SCALE.money) : null });
    if (k.voided) { add(line(!t || t.status === 'cancelled' ? 'voided' : 'cancel_waiting')); continue; }
    if (!t) { add(line(k.ledger === null ? 'not_queued' : k.ledger === 'hold' ? 'held' : k.sent ? 'missing_in_ledger' : 'not_sent')); continue; }
    if (t.status === 'cancelled') { add(line('cancelled_in_ledger')); continue; }
    if (toScaled(t.total, SCALE.money) !== mine) { add(line('amount_differs')); continue; }
    if (t.status === 'posted') posted[kind] += mine;
    add(line(t.status === 'posted' ? 'posted' : t.status === 'pending' ? 'waiting_approval' : 'ledger_error'));
  }
  for (const t of theirs.values()) add({ doc_ref: t.docKey, doc_no: t.docNo, result: 'only_in_ledger', kiot_total: null, ledger_total: fromScaled(toScaled(t.total, SCALE.money), SCALE.money) });
  const money = (n: bigint) => fromScaled(n, SCALE.money);
  return { date, ok: differences.length === 0, counts, sale_total: money(sums.sale), return_total: money(sums.ret), posted_sale_total: money(posted.sale), posted_return_total: money(posted.ret), receipt_total: money(sums.receipt), posted_receipt_total: money(posted.receipt), transfer_total: money(sums.transfer), posted_transfer_total: money(posted.transfer), differences };
}

/** Đơn, phiếu trả, phiếu chuyển tiền, từng đầu phiếu chuyển kho và phiếu thu QR (theo ngày tiền về) của ngày, kèm lần giao mới nhất. `ledger = null` = không có trong hàng đợi. */
export async function kiotDay(tx: Tx, tenantId: string, date: string): Promise<KiotDoc[]> {
  return (await sql<KiotDoc>`SELECT x.doc_ref, x.doc_no, x.total::text, d.ledger, coalesce(d.sent, false) AS sent, x.voided
    FROM (SELECT doc_ref, sale_no AS doc_no, total, sale_status = 'voided' AS voided FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND business_date = ${date}::date
          UNION ALL SELECT doc_ref, return_no, total, false FROM kiot_return WHERE tenant_id = ${tenantId}::bigint AND business_date = ${date}::date
          UNION ALL SELECT d.doc_ref || CASE WHEN h.n > 1 THEN ':s' || h.n ELSE '' END, d.receipt_no || CASE WHEN h.n > 1 THEN '-' || h.n ELSE '' END, h.amount, false
            FROM kiot_debt_receipt d JOIN kiot_debt_receipt_hl h ON h.id = d.id AND h.tenant_id = d.tenant_id WHERE d.tenant_id = ${tenantId}::bigint AND d.business_date = ${date}::date
          UNION ALL SELECT x.doc_ref, x.doc_no, 0, true FROM (SELECT DISTINCT ON (doc_ref) doc_ref, doc_no, business_date, cancel_requested_at, code FROM kiot_accounting_delivery
             WHERE tenant_id = ${tenantId}::bigint AND doc_type = 'customer_payment' AND doc_ref ~ ':s[0-9]+$' ORDER BY doc_ref, version DESC) x
            WHERE x.business_date = ${date}::date AND (x.cancel_requested_at IS NOT NULL OR x.code = 'VOIDED_BEFORE_SEND')
          UNION ALL SELECT ${SHIP_RECEIPT_PREFIX} || substr(s.doc_ref, 11) || ':' || h.seq, s.sale_no || '-SH' || CASE WHEN count(*) OVER (PARTITION BY s.id) > 1 THEN '-' || h.seq ELSE '' END, h.amount, s.sale_status = 'voided'
            FROM kiot_sale s JOIN kiot_sale_ship h ON h.sale_id = s.id AND h.tenant_id = s.tenant_id WHERE s.tenant_id = ${tenantId}::bigint AND s.business_date = ${date}::date
          UNION ALL SELECT ${SHIP_JOURNAL_PREFIX} || substr(s.doc_ref, 11), s.sale_no || '-SHK', sum(h.amount), s.sale_status = 'voided'
            FROM kiot_sale s JOIN kiot_sale_ship h ON h.sale_id = s.id AND h.tenant_id = s.tenant_id WHERE s.tenant_id = ${tenantId}::bigint AND s.business_date = ${date}::date GROUP BY s.id
          UNION ALL SELECT ${SHIFT_CASH_PREFIX} || c.id, 'CA-' || q.code || '-' || to_char(c.closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYYMMDD-HH24MI'), abs(c.difference), false
            FROM kiot_ca c JOIN kiot_quay q ON q.id = c.quay_id AND q.tenant_id = c.tenant_id WHERE c.tenant_id = ${tenantId}::bigint AND c.status = 'closed' AND c.difference <> 0
             AND c.closed_at >= ${date}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AND c.closed_at < (${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
          UNION ALL SELECT transfer_ref, transfer_no, amount, false FROM kiot_quy_chuyen WHERE tenant_id = ${tenantId}::bigint AND transfer_date = ${date}::date
          UNION ALL SELECT issue_ref, issue_no, 0, status = 'cancelled' FROM kiot_xuat_dc WHERE tenant_id = ${tenantId}::bigint AND doc_date = ${date}::date
          UNION ALL SELECT DISTINCT source_doc_ref, 'KK-' || right(source_doc_ref, 10), 0, false FROM kiot_stock_move WHERE tenant_id = ${tenantId}::bigint AND reason = 'adjust' AND starts_with(source_doc_ref, ${COUNT_PREFIX})
            AND created_at >= ${date}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AND created_at < (${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
          UNION ALL SELECT transfer_ref || CASE WHEN x.d > 1 THEN ':xuat:' || x.d ELSE '' END, transfer_no, 0, x.d < dot OR status IN ('rejected', 'cancelled') FROM kiot_chuyen_kho, LATERAL generate_series(1, dot) AS x(d)
            WHERE tenant_id = ${tenantId}::bigint AND NOT (status = 'draft' AND x.d = dot) AND doc_date = ${date}::date
          UNION ALL SELECT c.transfer_ref || CASE WHEN n.cause = '' THEN ':nhan:' ELSE ':bb:' END || n.n, c.transfer_no, 0, bool_and(n.cancelled_at IS NOT NULL)
            FROM kiot_chuyen_kho_nhan n JOIN kiot_chuyen_kho c ON c.tenant_id = n.tenant_id AND c.id = n.transfer_id
           WHERE n.tenant_id = ${tenantId}::bigint AND n.cause NOT IN ('sender_short', 'returned') AND (n.received_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ${date}::date GROUP BY 1, 2
          UNION ALL SELECT replace(s.doc_ref, 'kiot.sale:', ${RECEIPT_PREFIX}) || CASE WHEN h.n > 1 THEN ':s' || h.n ELSE '' END, s.sale_no || CASE WHEN h.n > 1 THEN '-' || h.n ELSE '' END, h.amount, false
            FROM kiot_sale s JOIN kiot_sale_payment_hl h ON h.sale_id = s.id AND h.tenant_id = s.tenant_id AND h.origin_id = s.qr_collection_id WHERE s.tenant_id = ${tenantId}::bigint AND qr_status = 'paid'
            AND qr_paid_at >= ${date}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AND qr_paid_at < (${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') x
    LEFT JOIN LATERAL (SELECT ledger, status IN ('pending', 'posted', 'accepted_error') AS sent FROM kiot_accounting_delivery
                        WHERE tenant_id = ${tenantId}::bigint AND doc_ref = x.doc_ref ORDER BY version DESC LIMIT 1) d ON true
   ORDER BY x.doc_no, x.doc_ref`.execute(tx)).rows;
}

export const reconcileDay = async (tx: Tx, tenantId: string, date: string, port: AccountingPort): Promise<DayReport> => compareDay(date, await kiotDay(tx, tenantId, date), await port.day(date));
