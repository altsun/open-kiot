// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:59 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ — MODEL thuần: dòng hàng trên bill, gom theo bộ combo giá cố định do máy chủ chia sẵn. ADAPT open-pos@104b3075:react/src/core/receipt.ts (comboGroups, buildReceipt).
//   Mỗi bộ: dòng tên bộ, các món (giá gốc của phần thuộc bộ), dòng "Giá lẻ … - giảm …"; phần dư ngoài bộ in như dòng thường. Tiền từng phần lấy từ máy chủ.
import type { Bundles, QuotedLine } from '../sale/api';
import { minus, showMoney, showQty, sum } from '../sale/money';

export interface BillItem { name: string; sku: string; unit: string; qty: string; price: string; discount: string; total: string; /** head = tên bộ, note = dòng cuối bộ. */ kind?: 'head' | 'note'; inBundle?: true }

const VI = { locale: 'vi' };
const vnd = (v: string) => showMoney(v, VI);
const label = (name: string, kind: 'head' | 'note'): BillItem => ({ name, sku: '', unit: '', qty: '', price: '', discount: '', total: '', kind });

export function billItems(lines: readonly QuotedLine[], bundles?: Bundles): BillItem[] {
  const row = (l: QuotedLine, qty: string, discount: string, total: string): BillItem => ({ name: l.is_gift ? `${l.name} (quà tặng)` : l.name, sku: l.sku, unit: l.unit, qty: showQty(qty, VI), price: vnd(l.unit_price_gross), discount: vnd(discount), total: vnd(total) });
  const byKey = new Map(lines.map((l) => [l.line_key, l]));
  // bộ có dòng không nằm trên bill này thì in từng dòng như thường, không in thiếu món
  const groups = (bundles?.groups ?? []).filter((g) => g.parts.length > 0 && g.parts.every((p) => byKey.has(p.line_key)));
  const whole = groups.length === (bundles?.groups.length ?? 0);
  if (!groups.length || !whole) return lines.map((l) => row(l, l.qty, l.discount_gross, l.gross));
  const out: BillItem[] = [], inGroup = new Set(groups.flatMap((g) => g.parts.map((p) => p.line_key)));
  for (const l of lines) {
    if (!inGroup.has(l.line_key)) { out.push(row(l, l.qty, l.discount_gross, l.gross)); continue; }
    for (const g of groups.filter((x) => x.parts[0]!.line_key === l.line_key)) {
      const retail = sum(g.parts.map((p) => p.gross));
      out.push(label(g.times > 1 ? `${g.name} × ${g.times}` : g.name, 'head'));
      for (const p of g.parts) out.push({ ...row(byKey.get(p.line_key)!, p.qty, '0', p.gross), price: '', discount: '', inBundle: true });
      out.push(label(`Giá lẻ ${vnd(retail)} - giảm ${vnd(minus(retail, sum(g.parts.map((p) => p.total))))}`, 'note'));
    }
    const rest = bundles!.rest.find((p) => p.line_key === l.line_key);
    if (rest) out.push(row(l, rest.qty, minus(rest.gross, rest.total), rest.total));
  }
  return out;
}
