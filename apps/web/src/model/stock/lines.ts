// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — MODEL thuần của bảng dòng hàng khi lập phiếu kho: ĐVT của dòng, tồn theo ĐVT đang chọn, thêm lại cùng mã thì cộng 1. PORT open-pos@104b3075:react/src/shared/ui/lineUnits.ts và khoTonXuat/AdjustmentExportPage.tsx (addProduct).
import { parseNum } from '@bizcity/web-shell/format';
import { fromScaled, SCALE, toScaled } from '@open-kiot/retail-kernel';
import { showQty, sumQty, type Fmt } from '../sale/money';
import { signQty } from './rows';

export interface Unit { unit: string; ratio: string }
/** `text` là chữ đang gõ ở ô SL; `stock` theo ĐVT nhỏ nhất. */
export interface Line { item_id: string; sku: string; name: string; units: Unit[]; unit: string; text: string; stock: string }
export interface Item { item_id: string; sku: string; name: string; unit: string; qty: string; units: readonly Unit[] }

const ratio = (s: string) => toScaled(s, SCALE.ratio), BONUS = 10n ** BigInt(SCALE.ratio - SCALE.qty);
/** Số lượng kho gõ tay: từ 0, được lẻ tới 4 số (hàng cân); khác ô SL bán chỉ nhận số nguyên. Không đọc được ⇒ null. */
export function readStock(text: string, f: Fmt): string | null {
  const n = parseNum(text, SCALE.qty, f);
  return n === null || n < 0 || n > 1e9 ? null : fromScaled(toScaled(n.toFixed(SCALE.qty), SCALE.qty), SCALE.qty);
}
/** ĐVT nhỏ nhất đứng đầu rồi tới tỉ lệ tăng dần; bỏ tên trùng (không phân biệt hoa thường) và tỉ lệ không dương. */
export function unitsOf(base: string, units: readonly Unit[]): Unit[] {
  const seen = new Set<string>(), out: Unit[] = [];
  for (const u of [{ unit: base, ratio: '1' }, ...[...units].filter((x) => signQty(x.ratio) > 0).sort((a, b) => (ratio(a.ratio) < ratio(b.ratio) ? -1 : 1))]) {
    const k = u.unit.trim().toLowerCase();
    if (k && !seen.has(k)) { seen.add(k); out.push({ unit: u.unit, ratio: u.ratio }); }
  }
  return out;
}
export function addLine(lines: readonly Line[], p: Item, f: Fmt): Line[] {
  if (lines.some((l) => l.item_id === p.item_id)) return lines.map((l) => (l.item_id === p.item_id ? { ...l, text: showQty(sumQty([readStock(l.text, f) ?? '0', '1']), f) } : l));
  const units = unitsOf(p.unit, p.units);
  return [...lines, { item_id: p.item_id, sku: p.sku, name: p.name, units, unit: units[0]!.unit, text: '1', stock: p.qty }];
}
/** Tồn quy về ĐVT đang chọn, bỏ phần lẻ; tồn âm hiện 0. */
export function stockIn(l: Pick<Line, 'units' | 'unit' | 'stock'>): string {
  const r = ratio(l.units.find((u) => u.unit === l.unit)?.ratio ?? '1'), s = toScaled(l.stock, SCALE.qty);
  return s <= 0n ? '0' : fromScaled(((s * BONUS) / r) * 10n ** BigInt(SCALE.qty), SCALE.qty);
}
export interface Ready { lines: { line_key: string; item_id: string; unit: string; qty: string }[]; /** Mã có ô SL gõ không ra số. */ bad: string[] }
/** Dòng gửi đi: SL trống hoặc 0 thì bỏ qua; gõ không ra số thì phải báo, không lặng lẽ bỏ. */
export function readyLines(lines: readonly Line[], f: Fmt): Ready {
  const out: Ready = { lines: [], bad: [] };
  lines.forEach((l) => {
    if (l.text.trim() === '') return;
    const n = readStock(l.text, f);
    if (n === null) out.bad.push(l.sku);
    else if (signQty(n) > 0) out.lines.push({ line_key: l.item_id, item_id: l.item_id, unit: l.unit, qty: n });
  });
  return out;
}
