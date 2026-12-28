// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:08 AM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-BAN — đổ đơn online vào giỏ màn bán. PORT open-pos@104b3075:react/src/features/cart/cartLogic.ts (openOnline): đơn đang mở ở hoá đơn nào thì về hoá đơn đó; hoá đơn đang mở còn trống thì dùng luôn, có hàng thì mở hoá đơn mới; đủ 10 hoá đơn thì không đổ.
import { activeTab, addTab, defaultUnit, isLocked, validQty, type CartState, type CartTab, type Env, type FoundItem } from '../sale/cart';
import type { CartCustomer } from '../sale/customer';
import { NOTE_MAX } from '../sale/extras';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { sign } from '../sale/money';
import type { OnlineOrder } from './api';
import type { OnlineFill } from './fill';

/** Đơn online của một hoá đơn, giữ cùng giỏ để tải lại trang vẫn còn lời nhắc. */
export interface OnlineBill { id: string; code: string; missing: string[]; notice: OnlineFill['notice'] }

const free = (t: CartTab): boolean => !isLocked(t) && !t.lines.length && !t.customer && !t.exchange && !t.online;
export const tabOfOnline = (s: CartState, id: string): CartTab | undefined => s.tabs.find((t) => t.online?.id === id);

/** Mặt hàng vừa ngừng bán (máy chủ không trả về) cũng là mã không đưa vào được. */
export function sellable(o: OnlineOrder, fill: OnlineFill, items: readonly FoundItem[]): OnlineFill | null {
  const has = new Set(items.map((x) => x.item_id)), lines = fill.lines.filter((l) => has.has(l.item_id));
  const gone = o.lines.filter((l) => l.item_id && !has.has(l.item_id)).map((l) => l.sku);
  return lines.length ? { ...fill, lines, missing: [...fill.missing, ...gone] } : null;
}

/** null = đã đủ số hoá đơn tối đa. */
export function openOnline(s: CartState, code: string, fill: OnlineFill, customer: CartCustomer, items: readonly FoundItem[], env: Env): CartState | null {
  const open = tabOfOnline(s, fill.online_id);
  if (open) return { ...s, activeId: open.id };
  const base = free(activeTab(s)) ? s : addTab(s, env);
  if (base === s && !free(activeTab(s))) return null;
  const lines = fill.lines.flatMap((l) => {
    const it = items.find((x) => x.item_id === l.item_id);
    if (!it || !validQty(l.qty)) return [];
    const unit = it.units.some((u) => u.unit === l.unit) ? l.unit : defaultUnit(it.units);
    return [{ key: env.id(), itemId: it.item_id, sku: it.sku, name: it.name, unit, units: it.units, qty: fromScaled(toScaled(l.qty, SCALE.qty), SCALE.qty), available: it.qty_available }];
  });
  return { ...base, tabs: base.tabs.map((t) => (t.id !== base.activeId ? t : { ...t, lines, customer, note: fill.note.slice(0, NOTE_MAX), touchedAt: env.now, online: { id: fill.online_id, code, missing: fill.missing, notice: fill.notice },
    ...(fill.source ? { source: fill.source } : {}), ...(sign(fill.ship) > 0 ? { ship: fill.ship.replace(/\.0+$/, '') } : {}) })) };
}
