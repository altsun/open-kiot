// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 12:09 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — ai được nhận trả ở đâu (không I/O): đơn của cửa hàng khác chỉ nhận khi cùng mã số thuế; tình trạng từng dòng; phiếu trả phải khớp yêu cầu đã duyệt.
//   Port open-ketoan@e387cf7f4:modules/pos/api/domain/returns.ts (otherShopProblem, sameReturnLines, ReturnCondition) và open-pos POS-RULE-118 (sameTaxCode).
import { SCALE, toScaled } from './decimal.js';
import { taxDigits } from './hoa-don.js';
import { ReturnRuleError } from './returns.js';

/** good = nguyên vẹn, về kho bán; bad = lỗi hoặc hết hạn, về kho hàng trả lại. */
export type ReturnCondition = 'good' | 'bad';
export interface ConditionLine { lineKey: string; qty: string; condition?: ReturnCondition }

/** Cùng mã số thuế: bỏ khoảng trắng và gạch rồi so nguyên mã; thiếu một bên là không cùng. */
export const sameTaxCode = (a: string, b: string): boolean => taxDigits(a) !== '' && taxDigits(a) === taxDigits(b);

export type OtherShopCause = 'OFF' | 'TAX_CODE_MISSING' | 'TAX_CODE_DIFFERENT';
export interface OtherShopInput { saleBranch: string; saleTaxCode: string; branch: string; taxCode: string; /** Chi nhánh nhận trả có nhận đơn của cửa hàng khác không. */ accepts: boolean; /** Đã có người duyệt cho đúng đơn này: bỏ qua công tắc, vẫn xét mã số thuế. */ approved?: boolean }
/** Vì sao chi nhánh này không nhận trả đơn đó; null = nhận được. Chỉ OFF là xin duyệt được. */
export function otherShopBlock(x: OtherShopInput): { cause: OtherShopCause; branches: string[] } | null {
  if (x.saleBranch === x.branch) return null;
  if (!x.accepts && !x.approved) return { cause: 'OFF', branches: [x.branch] };
  const missing = [...(taxDigits(x.saleTaxCode) ? [] : [x.saleBranch]), ...(taxDigits(x.taxCode) ? [] : [x.branch])];
  if (missing.length) return { cause: 'TAX_CODE_MISSING', branches: missing };
  return sameTaxCode(x.saleTaxCode, x.taxCode) ? null : { cause: 'TAX_CODE_DIFFERENT', branches: [x.saleBranch, x.branch] };
}

/** Tình trạng từng dòng của phiếu. Một dòng đơn về một kho, nên hai tình trạng cho cùng dòng thì phần lỗi phải lập phiếu riêng. */
export function conditionsOf(lines: readonly ConditionLine[]): Map<string, ReturnCondition> {
  const out = new Map<string, ReturnCondition>();
  for (const l of lines) {
    const c = l.condition ?? 'good', was = out.get(l.lineKey);
    if (was && was !== c) throw new ReturnRuleError('RETURN_CONDITION', `Dòng ${l.lineKey}: một phiếu trả chỉ ghi một tình trạng cho mỗi dòng, phần lỗi lập phiếu trả riêng`, { line_key: l.lineKey });
    out.set(l.lineKey, c);
  }
  return out;
}

/** Phiếu trả đúng nội dung đã duyệt: cùng dòng, cùng số lượng, cùng tình trạng; thứ tự và cách tách dòng không tính. */
export function sameReturnLines(approved: readonly ConditionLine[], asked: readonly ConditionLine[]): boolean {
  const sum = (ls: readonly ConditionLine[]) => {
    const m = new Map<string, bigint>();
    for (const l of ls) { const k = `${l.condition ?? 'good'}|${l.lineKey}`; m.set(k, (m.get(k) ?? 0n) + toScaled(l.qty, SCALE.qty)); }
    return m;
  };
  const a = sum(approved), b = sum(asked);
  return a.size === b.size && [...a].every(([k, q]) => b.get(k) === q);
}
