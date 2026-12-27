// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:16 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — phiếu xuất điều chỉnh (thuần, không I/O): lý do xuất, quy số lượng về ĐVT nhỏ nhất.
//   Nguồn: open-pos@104b3075 functions/ajax/class-tgs-pos-ajax-adjustment-export.php (get_reason_options:69, resolve_unit_ratio, create_request);
//   open-ketoan@e387cf7f4 modules/xuat-dieu-chinh/api/domain/phieu.ts (computeLines, overStock: cộng mọi dòng cùng mã rồi mới so tồn).
import { fromScaled, SCALE, toScaled } from './decimal.js';
import type { UnitDef } from './price-list.js';

/** Danh sách cố định của OpenPOS, mã giữ nguyên để báo cáo cũ và mới cộng được với nhau. */
export const EXPORT_REASONS = [
  ['XSD1', 'Xuất sử dụng vật tư / hàng hoá cho bộ phận bán hàng'], ['XSD2', 'Xuất sử dụng vật tư / hàng hoá cho bộ phận quản lý'], ['XMKT1', 'Xuất dùng thử cho khách hàng'],
  ['CPMAR', 'Chi phí marketing'], ['XTA', 'Xuất tặng'], ['XTA1.2', 'Xuất tặng (XTA1.2)'], ['XTA1.4', 'Xuất tặng (XTA1.4)'], ['XTA2', 'Xuất thưởng'], ['XTA3', 'Xuất ngoại giao'],
  ['XTA_64113', 'Xuất tặng — chi phí bán hàng (64113)'], ['XTA_64118', 'Xuất tặng — chi phí bán hàng khác (64118)'], ['XTA_642', 'Xuất tặng — chi phí quản lý (642)'],
  ['XDT_641', 'Xuất đào tạo bộ phận bán hàng'], ['XDT_642', 'Xuất đào tạo bộ phận quản lý'], ['XHH01', 'Huỷ hàng hỏng'], ['XHH02', 'Hàng thất thoát'], ['XHH03', 'Huỷ hàng cận date'],
  ['XKK', 'Xuất kiểm kê'], ['XDC', 'Điều chỉnh kho / mã'],
] as const satisfies readonly (readonly [string, string])[];
export type ExportReason = (typeof EXPORT_REASONS)[number][0];
export const exportReasonLabel = (code: string): string => EXPORT_REASONS.find(([c]) => c === code)?.[1] ?? code;

export const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** Mã lý do có tên hoặc mã chứa chữ cần tìm, không phân biệt dấu và hoa thường. */
export const reasonsMatching = (q: string): string[] => EXPORT_REASONS.filter(([c, l]) => boDau(`${c} - ${l}`).includes(boDau(q.trim()))).map(([c]) => c);

export type BaseQty = { ok: true; qtyBase: string; ratio: string } | { ok: false; code: 'UNIT_UNKNOWN' | 'QTY_INVALID' };
/** Số lượng theo ĐVT chọn ⇒ ĐVT nhỏ nhất. Tỉ lệ lấy từ danh mục, không từ người gọi; quá 4 số lẻ thì báo, không làm tròn. */
export function toBaseQty(qty: string, unit: string | undefined, units: readonly UnitDef[]): BaseQty {
  const u = unit ? units.find((x) => x.unit === unit) : units[0];
  if (!u) return { ok: false, code: 'UNIT_UNKNOWN' };
  const raw = toScaled(qty, SCALE.qty) * toScaled(u.ratio, SCALE.ratio), k = 10n ** BigInt(SCALE.ratio);
  if (raw <= 0n || raw % k !== 0n) return { ok: false, code: 'QTY_INVALID' };
  return { ok: true, qtyBase: fromScaled(raw / k, SCALE.qty), ratio: fromScaled(toScaled(u.ratio, SCALE.ratio), SCALE.ratio) };
}
