// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — MODEL tồn có hoá đơn và phần không hoá đơn (Z) của mặt hàng trong giỏ. PORT open-pos@104b3075:react/src/features/cart/stockZ.ts: phần Z quy về ĐVT của dòng, làm tròn xuống, 0 thì không hiện.
import { SCALE, toScaled } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../http';
import type { CartLine, CartState } from './cart';
import { sellable } from './stock-guard';

export interface InvoicedStock { item_id: string; invoiced: string; z: string; at: string }
export const MAX_IDS = 100;
export const loadInvoiced = (call: KeyedCall, quay: string, ids: string) => call('kiot.invoiced-stock.get', { quay, ids }, { timeoutMs: 10_000 }) as Promise<{ enabled: boolean; items: InvoicedStock[] }>;

const Q = (v: string) => toScaled(v, SCALE.qty);
/** Phần Z theo ĐVT đang bán của dòng. */
export function zUnits(l: Pick<CartLine, 'unit' | 'units'>, z: string): string {
  const ratio = toScaled(l.units.find((u) => u.unit === l.unit)?.ratio ?? '1', SCALE.ratio), one = 10n ** BigInt(SCALE.ratio), n = Q(z);
  return n > 0n && ratio > 0n ? String((n * one) / (Q('1') * ratio)) : '0';
}
/** Dòng bán: số nhỏ hơn giữa tồn quầy và phần có hoá đơn. Quà không ăn vào phần có hoá đơn ở đây vì có thể đi bill Z hoặc lấy ở kho quà; máy chủ kiểm lại lúc chốt. */
export function sellableInvoiced(s: CartState, tabId: string, l: CartLine, inv: InvoicedStock | undefined): ReturnType<typeof sellable> {
  const all = sellable(s, tabId, l);
  if (!inv || l.gift) return all;
  const own = sellable({ ...s, tabs: s.tabs.map((t) => ({ ...t, lines: t.lines.filter((x) => !x.gift) })) }, tabId, { ...l, available: inv.invoiced });
  return { ...(BigInt(own.qty) < BigInt(all.qty) ? own : all), over: own.over || all.over };
}
