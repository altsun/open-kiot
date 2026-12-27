// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:23 PM Johnny Chu - Chu Hoàng Anh] P4-4 — đối soát một ngày bán: từng chứng từ Kiot so với Kế toán theo docKey. Chỉ đọc, không sửa bên nào.
//   posted và pending luôn tách riêng: chờ ghi sổ chưa phải đã ghi sổ (open-ketoan sales.pos-store-day-realtime R09).
import { sql } from 'kysely';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import type { AccountingPort, LedgerDayRow } from './port.js';

export const DAY_RESULTS = ['posted', 'waiting_approval', 'not_sent', 'held', 'not_queued', 'amount_differs', 'missing_in_ledger', 'ledger_error', 'cancelled_in_ledger', 'only_in_ledger'] as const;
export type DayResult = (typeof DAY_RESULTS)[number];
/** Kết quả không cần ai xử lý: đã ghi sổ, chờ duyệt, giữ lại theo cắt chuyển. */
const FINE: ReadonlySet<DayResult> = new Set(['posted', 'waiting_approval', 'held']);

export interface KiotDoc { doc_ref: string; doc_no: string; total: string; ledger: 'post' | 'hold' | null; sent: boolean }
export interface DayLine { doc_ref: string; doc_no: string; result: DayResult; kiot_total: string | null; ledger_total: string | null }
export interface DayReport { date: string; ok: boolean; counts: Record<DayResult, number>; sale_total: string; return_total: string; posted_sale_total: string; posted_return_total: string; differences: DayLine[] }

const isReturn = (ref: string) => ref.startsWith('kiot.return:');

/** Thuần: ghép hai danh sách của cùng một ngày. */
export function compareDay(date: string, kiot: readonly KiotDoc[], ledger: readonly LedgerDayRow[]): DayReport {
  const theirs = new Map(ledger.map((l) => [l.docKey, l]));
  const counts = Object.fromEntries(DAY_RESULTS.map((r) => [r, 0])) as Record<DayResult, number>;
  const sums = { sale: 0n, ret: 0n, postedSale: 0n, postedRet: 0n };
  const differences: DayLine[] = [];
  const add = (l: DayLine) => { counts[l.result]++; if (!FINE.has(l.result)) differences.push(l); };
  for (const k of kiot) {
    const t = theirs.get(k.doc_ref), mine = toScaled(k.total, SCALE.money), ret = isReturn(k.doc_ref);
    theirs.delete(k.doc_ref);
    if (ret) sums.ret += mine; else sums.sale += mine;
    const line = (result: DayResult): DayLine => ({ doc_ref: k.doc_ref, doc_no: k.doc_no, result, kiot_total: fromScaled(mine, SCALE.money), ledger_total: t ? fromScaled(toScaled(t.total, SCALE.money), SCALE.money) : null });
    if (!t) { add(line(k.ledger === null ? 'not_queued' : k.ledger === 'hold' ? 'held' : k.sent ? 'missing_in_ledger' : 'not_sent')); continue; }
    if (t.status === 'cancelled') { add(line('cancelled_in_ledger')); continue; }
    if (toScaled(t.total, SCALE.money) !== mine) { add(line('amount_differs')); continue; }
    if (t.status === 'posted') { if (ret) sums.postedRet += mine; else sums.postedSale += mine; }
    add(line(t.status === 'posted' ? 'posted' : t.status === 'pending' ? 'waiting_approval' : 'ledger_error'));
  }
  for (const t of theirs.values()) add({ doc_ref: t.docKey, doc_no: t.docNo, result: 'only_in_ledger', kiot_total: null, ledger_total: fromScaled(toScaled(t.total, SCALE.money), SCALE.money) });
  const money = (n: bigint) => fromScaled(n, SCALE.money);
  return { date, ok: differences.length === 0, counts, sale_total: money(sums.sale), return_total: money(sums.ret), posted_sale_total: money(sums.postedSale), posted_return_total: money(sums.postedRet), differences };
}

/** Đơn và phiếu trả của ngày, kèm lần giao mới nhất. `ledger = null` = không có trong hàng đợi. */
export async function kiotDay(tx: Tx, tenantId: string, date: string): Promise<KiotDoc[]> {
  return (await sql<KiotDoc>`SELECT x.doc_ref, x.doc_no, x.total::text, d.ledger, coalesce(d.sent, false) AS sent
    FROM (SELECT doc_ref, sale_no AS doc_no, total, id FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND business_date = ${date}::date
          UNION ALL SELECT doc_ref, return_no, total, id FROM kiot_return WHERE tenant_id = ${tenantId}::bigint AND business_date = ${date}::date) x
    LEFT JOIN LATERAL (SELECT ledger, status IN ('pending', 'posted', 'accepted_error') AS sent FROM kiot_accounting_delivery
                        WHERE tenant_id = ${tenantId}::bigint AND doc_ref = x.doc_ref ORDER BY version DESC LIMIT 1) d ON true
   ORDER BY x.doc_no`.execute(tx)).rows;
}

export const reconcileDay = async (tx: Tx, tenantId: string, date: string, port: AccountingPort): Promise<DayReport> => compareDay(date, await kiotDay(tx, tenantId, date), await port.day(date));
