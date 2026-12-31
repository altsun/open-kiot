// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:11 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — tính một phiếu trả trước khi ghi: tiền hoàn, hạn trả, tình trạng và kho nhận từng dòng. Dùng chung cho lập phiếu trả và gửi yêu cầu duyệt, nên hai bên cùng một số.
import { Errors } from '@bizcity/platform/core/errors';
import { computeReturn, conditionsOf, daysSince, ReturnRuleError, type ConditionLine, type ReturnCondition, type ReturnResult } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { loadLines, type SaleRow } from '../ban-hang/tra-hang-nap.js';
import { PENDING_CODE, pendingMessage } from '../ban-mat-mang/cho-duyet.js';
import { badKhoOf, type BranchRule } from './luat.js';

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export interface AskedLine { line_key: string; qty: string; condition?: ReturnCondition | undefined }
export const conditionLines = (ls: readonly AskedLine[]): ConditionLine[] => ls.map((l) => ({ lineKey: l.line_key, qty: l.qty, condition: l.condition ?? 'good' }));

/** L2-HUY — đơn chờ tiền QR chưa hoàn tất: không trả hàng (open-ketoan return-service.ts:159 NOT_COMPLETED). */
export function assertReturnable(s: SaleRow): void {
  if (s.pending) throw Errors.conflict(pendingMessage(s.sale_no), { code: PENDING_CODE, sale_no: s.sale_no }); // P-OFF
  if (s.sale_status === 'voided' || s.sale_status === 'awaiting_payment') throw Errors.conflict(`Đơn ${s.sale_no} ${s.sale_status === 'voided' ? 'đã huỷ' : 'còn chờ trả tiền'}, không trả hàng được`, { code: 'SALE_NOT_RETURNABLE', status: s.sale_status });
}

export interface Weighed { r: ReturnResult; rows: Awaited<ReturnType<typeof loadLines>>['rows']; late: boolean; conditions: Map<string, ReturnCondition>; /** Kho hàng lỗi; trống khi phiếu không có hàng lỗi. */ badKho: string }
export async function weighReturn(tx: Tx, t: string, x: { sale: SaleRow; branch: string; rule: BranchRule; lines: readonly AskedLine[]; reason: string; approved: boolean }): Promise<Weighed> {
  const { rows, sold, done } = await loadLines(tx, t, x.sale.id), asked = conditionLines(x.lines);
  try {
    const conditions = conditionsOf(asked);
    const r = computeReturn({ lines: sold, done, request: asked, reason: x.reason, businessDate: x.sale.business_date, today: today(), days: x.rule.days, approved: x.approved });
    const badKho = [...conditions.values()].includes('bad') ? await badKhoOf(tx, t, x.branch, x.rule) : '';
    return { r, rows, late: daysSince(x.sale.business_date, today()) > x.rule.days, conditions, badKho };
  } catch (e) {
    if (e instanceof ReturnRuleError) throw Errors.validation(e.message, { code: e.code, ...e.details });
    throw e;
  }
}
