// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — CONTROLLER bật, tắt hiệu ứng động; nhớ theo máy, nút và lớp hình cùng đọc một chỗ.
import { useSyncExternalStore } from 'react';
import { EFFECT_SLOT, effectOf, effectsOn } from '../../model/settings/effects';
import { themeAt } from '../../model/settings/theme';
import { useShopInfo } from '../print/shop-info';

const read = (): string | null => { try { return localStorage.getItem(EFFECT_SLOT); } catch { return null; } };
let on: boolean | null = null;
const now = (): boolean => (on ??= effectsOn(read(), matchMedia('(prefers-reduced-motion: reduce)').matches));
const listeners = new Set<() => void>();
function toggle() {
  on = !now();
  try { localStorage.setItem(EFFECT_SLOT, on ? 'bat' : 'tat'); } catch { /* nuot-loi: máy chặn lưu thì vẫn đổi trong lần mở này */ }
  for (const l of listeners) l();
}
export function useEffects(quay: string | null) {
  const shop = useShopInfo(), bat = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, now);
  return { effect: effectOf(themeAt(shop, quay)), on: bat, toggle };
}
