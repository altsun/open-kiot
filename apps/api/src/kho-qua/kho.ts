// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:42 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — dòng nào xuất ở kho nào. Chi nhánh có kho quà ⇒ mọi dòng quà (khuyến mại, đổi điểm, quà tay) trừ kho quà; không có ⇒ trừ kho bán.
//   Port open-ketoan@e387cf7f4:modules/pos/api/catalog.ts warehousesFor và domain/order.ts lineWarehouse. Thuế, bill Z, giá vốn không suy từ kho.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { stockNeeds, type QuotedLine } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { sellsFrom } from '../tra-hang/luat.js';

export interface KhoQua { /** Kho xuất quà. */ kho: string; /** Là kho quà riêng, không phải kho bán. */ rieng: boolean; /** Khai sai: có quà thì không bán, không nhận trả được. */ loi: string }
interface Quay { kho: string; chiNhanh: string; qua?: KhoQua }
type Dong = Pick<QuotedLine, 'itemId' | 'qtyBase' | 'isGift'>;

export async function khoQua(tx: Tx, t: string, q: Quay): Promise<KhoQua> {
  const kho = (await sql<{ kho: string }>`SELECT kho FROM kiot_kho_qua WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${q.chiNhanh} AND dang_dung`.execute(tx)).rows[0]?.kho;
  if (kho === undefined) return { kho: q.kho, rieng: false, loi: '' };
  const loi = await khoQuaSai(tx, t, kho);
  return loi ? { kho: q.kho, rieng: false, loi } : { kho, rieng: true, loi: '' };
}
/** Vì sao kho này không làm kho quà được; trống = được. */
export async function khoQuaSai(tx: Tx, t: string, kho: string): Promise<string> {
  const quay = await sellsFrom(tx, t, kho);
  if (quay) return `kho ${kho} đang là kho bán của quầy ${quay}`;
  const loi = (await sql<{ cn: string }>`SELECT chi_nhanh AS cn FROM kiot_luat_tra WHERE tenant_id = ${t}::bigint AND bad_kho = ${kho} LIMIT 1`.execute(tx)).rows[0];
  return loi ? `kho ${kho} đang là kho hàng trả lại của chi nhánh ${loi.cn || '(chung)'}` : '';
}
export function chanKhoQuaSai(q: KhoQua, cn: string): void {
  if (q.loi) throw Errors.conflict(`Kho quà của chi nhánh ${cn} không dùng được: ${q.loi}. Khai lại ở Kho quà`, { code: 'GIFT_KHO_INVALID', branch: cn });
}

export const khoCua = (q: Quay, l: Pick<Dong, 'isGift'>): string => (l.isGift && q.qua ? q.qua.kho : q.kho);
/** Kho nêu ở dòng chứng từ gửi Kế toán: chỉ khi chi nhánh có kho quà riêng. */
export const khoSo = (q: Quay, l: Pick<Dong, 'isGift'>): string => (q.qua?.rieng ? khoCua(q, l) : '');

/** Số cần trừ của từng kho, kho theo thứ tự mã: ai khoá nhiều kho cũng theo đúng thứ tự này. */
export function canTru(q: Quay, lines: readonly Dong[]): [string, Map<string, string>][] {
  return [...new Set(lines.map((l) => khoCua(q, l)))].sort().map((kho) => [kho, stockNeeds(lines.filter((l) => khoCua(q, l) === kho))]);
}
