// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:10 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — luật nhận trả của một chi nhánh và hai chỗ chặn máy bán: đơn của cửa hàng khác, đơn đã lên hoá đơn có mã số thuế người mua.
//   Port open-ketoan@e387cf7f4:modules/pos/api/domain/returns.ts (otherShopProblem, taxInvoiceMessage) và settings.ts (return_days_by_shop, return_bad_warehouses, return_cross_shop).
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { PENDING_CODE, pendingMessage } from '../ban-mat-mang/cho-duyet.js';
import { getSetting } from '@bizcity/platform/core/settings';
import { otherShopBlock } from '@open-kiot/retail-kernel';
import { RETURN_DAYS_KEY } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';

type Db = Parameters<typeof getSetting>[0];
/** Trả đơn đã lên hoá đơn có mã số thuế người mua: việc của kế toán, không vai cửa hàng nào có sẵn. */
export const PERM_TAX_RETURN = 'kiot:tra-hang-hoa-don' as const;

/** Hạn trả chung của cửa hàng (ngày lịch); giá trị lạ ⇒ 3 như OpenPOS. */
export async function returnDays(db: Db, tenantId: string): Promise<number> {
  const v = Number((await getSetting(db, tenantId, RETURN_DAYS_KEY)).value);
  return Number.isInteger(v) && v >= 0 && v <= 365 ? v : 3;
}

export interface BranchRule { taxCode: string; badKho: string; days: number; accepts: boolean }
/** Luật của chi nhánh nhận trả; chưa khai thì theo mặc định của cửa hàng. */
export async function ruleOf(tx: Tx, t: string, branch: string): Promise<BranchRule> {
  const r = (await sql<{ tax_code: string; bad_kho: string; return_days: number | null; accept_other: boolean }>`
    SELECT tax_code, bad_kho, return_days, accept_other FROM kiot_luat_tra WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${branch}`.execute(tx)).rows[0];
  return { taxCode: r?.tax_code ?? '', badKho: r?.bad_kho ?? '', days: r?.return_days ?? await returnDays(tx as never, t), accepts: r?.accept_other ?? true };
}

/** Quầy đang bán bằng kho này: hàng lỗi không được về đây. */
export async function sellsFrom(tx: Tx, t: string, kho: string): Promise<string | null> {
  return (await sql<{ code: string }>`SELECT code FROM kiot_quay WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND archived_at IS NULL ORDER BY code LIMIT 1`.execute(tx)).rows[0]?.code ?? null;
}

/** Kho nhận hàng lỗi của chi nhánh; chưa khai, hoặc kho đã thành kho bán, thì không nhận hàng lỗi. */
export async function badKhoOf(tx: Tx, t: string, branch: string, rule: BranchRule): Promise<string> {
  const name = branch || '(chung)';
  if (!rule.badKho) throw Errors.validation(`Chi nhánh ${name} chưa khai kho hàng trả lại cho hàng lỗi / hết hạn`, { code: 'RETURN_NO_BAD_KHO', branch, hint: 'Người có quyền sửa cấu hình khai ở luật trả hàng của chi nhánh' });
  const quay = await sellsFrom(tx, t, rule.badKho);
  if (quay) throw Errors.validation(`Kho hàng trả lại ${rule.badKho} của chi nhánh ${name} đang là kho bán của quầy ${quay}`, { code: 'RETURN_BAD_KHO_SELLS', branch, kho: rule.badKho, quay });
  return rule.badKho;
}

export interface Block { code: 'RETURN_OTHER_SHOP' | 'RETURN_TAX_INVOICE' | typeof PENDING_CODE; cause: string; message: string; /** Xin duyệt được. */ approvable: boolean }
interface GateInput { sale: { id: string; sale_no: string; branch: string; pending: boolean }; branch: string; rule: BranchRule; crossApproved: boolean; mayTaxReturn: boolean }
/** Mọi lý do chi nhánh này không lập được phiếu trả cho đơn (chưa kể hạn trả). */
export async function blocksOf(tx: Tx, t: string, g: GateInput): Promise<Block[]> {
  const out: Block[] = [], from = g.sale.branch || '(chung)';
  if (g.sale.pending) out.push({ code: PENDING_CODE, cause: 'PENDING_REVIEW', approvable: false, message: pendingMessage(g.sale.sale_no) }); // P-OFF
  if (g.sale.branch !== g.branch) {
    const o = otherShopBlock({ saleBranch: g.sale.branch, saleTaxCode: (await ruleOf(tx, t, g.sale.branch)).taxCode, branch: g.branch, taxCode: g.rule.taxCode, accepts: g.rule.accepts, approved: g.crossApproved });
    if (o) {
      const at = o.branches.map((b) => b || '(chung)').join(', ');
      out.push({ code: 'RETURN_OTHER_SHOP', cause: o.cause, approvable: o.cause === 'OFF', message: {
        OFF: `Đơn ${g.sale.sale_no} bán ở cửa hàng ${from}; cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, muốn nhận phải gửi yêu cầu duyệt`,
        TAX_CODE_MISSING: `Đơn ${g.sale.sale_no} bán ở cửa hàng ${from}: chưa khai mã số thuế chi nhánh ${at}, chỉ nhận trả khi hai cửa hàng cùng mã số thuế`,
        TAX_CODE_DIFFERENT: `Đơn ${g.sale.sale_no} bán ở cửa hàng ${from}, khác mã số thuế: mang về trả ở cửa hàng cùng mã số thuế`,
      }[o.cause] });
    }
  }
  if (!g.mayTaxReturn) {
    // hoá đơn lỗi mà chắc chắn chưa phát hành thì chưa có gì phải điều chỉnh
    const inv = (await sql<{ tax_code: string }>`SELECT buyer->>'tax_code' AS tax_code FROM kiot_einvoice WHERE tenant_id = ${t}::bigint AND sale_id = ${g.sale.id}::bigint AND return_id IS NULL
      AND coalesce(buyer->>'tax_code', '') <> '' AND state <> 'skipped' AND (state <> 'issue_error' OR uncertain)`.execute(tx)).rows[0];
    if (inv) out.push({ code: 'RETURN_TAX_INVOICE', cause: 'TAX_CODE', approvable: false, message: `Đơn ${g.sale.sale_no} đã lên hoá đơn cho mã số thuế ${inv.tax_code}: máy bán không trả / đổi, kế toán lập phiếu trả kèm hoá đơn điều chỉnh` });
  }
  return out;
}

export async function assertReturnHere(tx: Tx, t: string, g: GateInput): Promise<void> {
  const b = (await blocksOf(tx, t, g))[0];
  if (b) throw Errors.conflict(b.message, { code: b.code, cause: b.cause, approvable: b.approvable, sale_branch: g.sale.branch });
}
