// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:00 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — MODEL thuần của sổ quỹ: khoảng ngày, kiểm khoản ghi tay (luật của retail-kernel), chi nhánh phải chọn. Theo open-pos@104b3075:react/src/features/quy/quy.ts.
import { FundRuleError, checkFundEntry } from '@open-kiot/retail-kernel';
import type { ServerError } from '../sale/attempt';
import { sum } from '../sale/money';

/** Sổ quỹ của chi nhánh đang tắt ⇒ mã chi nhánh; lỗi khác ⇒ null. */
export function fundOff(e: unknown): string | null {
  const d = (e as { details?: { code?: unknown; chi_nhanh?: unknown } } | null)?.details;
  return d?.code === 'FUND_OFF' ? String(d.chi_nhanh ?? '') : null;
}
export interface FundRange { from: string; to: string }
export type Quick = 'today' | '7' | '30';
export const QUICK: readonly Quick[] = ['today', '7', '30'];

const back = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
/** Tính lùi từ ngày của máy chủ, không theo đồng hồ máy bán. */
export const quickRange = (kind: Quick, today: string): FundRange => ({ from: back(today, kind === '7' ? 6 : kind === '30' ? 29 : 0), to: today });
/** Chọn "từ ngày" vượt "đến ngày" thì kéo "đến ngày" theo; chọn "đến ngày" sớm hơn "từ ngày" cũng vậy. */
export const fixRange = (r: FundRange): FundRange => (r.from > r.to ? { from: r.from, to: r.from } : r);

/** Nút cộng nhanh ở hộp ghi sổ. */
export const AMOUNT_PRESETS = ['100000', '500000', '1000000', '5000000'] as const;
export const addAmount = (now: string | null, plus: string): string => sum([now ?? '0', plus]);

export type EntryIssue = 'fund_need_amount' | 'fund_not_thousand' | 'fund_future' | 'fund_bad_entry';
/** Kiểm trước khi ghi, cùng luật với máy chủ. */
export function entryIssue(e: { type: string; amount: string | null; date: string; today: string }): EntryIssue | null {
  if (e.amount === null) return 'fund_need_amount';
  try { checkFundEntry({ ...e, amount: e.amount }); return null; } catch (x) {
    if (!(x instanceof FundRuleError)) throw x;
    return x.code === 'AMOUNT_INVALID' ? 'fund_need_amount' : x.code === 'AMOUNT_STEP' ? 'fund_not_thousand' : x.code === 'FUTURE_DATE' ? 'fund_future' : 'fund_bad_entry';
  }
}
/** Chỗ dễ ghi trùng. */
export const entryWarn = (type: string): 'fund_warn_opening' | 'fund_warn_deposit' | null => (type === 'opening_cash' ? 'fund_warn_opening' : type === 'bank_deposit' ? 'fund_warn_deposit' : null);

/** Cửa hàng nhiều chi nhánh: máy chủ trả danh sách để chọn. */
export function branchesToPick(e: unknown): string[] | null {
  const d = (e as ServerError | null)?.details;
  return d?.code === 'BRANCH_REQUIRED' && Array.isArray(d.branches) ? d.branches.map(String) : null;
}
