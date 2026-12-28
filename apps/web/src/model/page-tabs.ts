// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:54 PM Johnny Chu - Chu Hoàng Anh] L1-TAB — MODEL thuần: tab trang của máy bán (PORT open-pos@104b3075:react/src/features/sale/legacy/pageTabs.ts). Bán hàng là tab gốc, tab ghim đứng đầu, tối đa 10 tab.
import { SALE_HASH } from './route';

export const SALE_TAB = 'ban-hang';
export const TAB_MAX = 10;
/** `gen` tăng thì trang được dựng lại từ đầu; không đổi thì giữ nguyên bộ lọc, trang đang xem dở. */
export interface PageTab { key: string; hash: string; pinned: boolean; gen: number; /** Đã xem lần nào chưa: tab ghim chỉ dựng khi xem lần đầu. */ seen: boolean }
export interface TabsState { tabs: readonly PageTab[]; active: string }

/** Mỗi màn một tab: đoạn đầu của địa chỉ. */
export const tabKey = (hash: string): string => /^#\/?([^/?]*)/.exec(hash)?.[1] || SALE_TAB;
export const pinned = (hash: string): PageTab => ({ key: tabKey(hash), hash, pinned: true, gen: 0, seen: false });
// [2026-12-28 05:58 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-TAB — tab ghim theo công tắc của cửa hàng
/** Bật: ghim ngay sau tab `after`, trang đang mở sẵn thì giữ nguyên nội dung. Tắt: bỏ tab, đang xem thì về Bán hàng. Không có gì đổi thì trả đúng trạng thái cũ. */
export function pinIf(s: TabsState, hash: string, on: boolean, after: string): TabsState {
  const key = tabKey(hash), found = s.tabs.find((t) => t.key === key);
  if (on ? found?.pinned : !found) return s;
  const tabs = s.tabs.filter((t) => t !== found);
  if (!on) return { tabs, active: s.active === key ? SALE_TAB : s.active };
  tabs.splice(tabs.findIndex((t) => t.key === tabKey(after)) + 1, 0, found ? { ...found, pinned: true } : pinned(hash));
  return { ...s, tabs };
}
const pins = (tabs: readonly PageTab[]) => tabs.filter((t) => t.pinned).length;

/**
 * Mở địa chỉ. Màn đã có tab thì chuyển sang tab đó, không mở trùng; tới từ màn khác bằng một địa chỉ khác lần trước (vd một đơn cụ thể) thì dựng lại để mở đúng chỗ.
 * Chạm trần thì bỏ tab cũ nhất không ghim, không đang xem, không có thay đổi chưa lưu (`dirty`).
 */
export function visit(s: TabsState, hash: string, dirty: ReadonlySet<string> = new Set()): TabsState {
  const key = tabKey(hash);
  if (key === SALE_TAB) return s.active === SALE_TAB ? s : { ...s, active: SALE_TAB };
  const found = s.tabs.find((t) => t.key === key);
  if (found) {
    if (s.active === key && found.hash === hash && found.seen) return s;
    const again = found.seen && s.active !== key && found.hash !== hash && !dirty.has(key);
    return { active: key, tabs: s.tabs.map((t) => (t === found ? { ...t, hash, seen: true, gen: again ? t.gen + 1 : t.gen } : t)) };
  }
  let tabs = s.tabs;
  if (tabs.length >= TAB_MAX) {
    const old = tabs.find((t) => !t.pinned && t.key !== s.active && !dirty.has(t.key));
    if (old) tabs = tabs.filter((t) => t !== old);
  }
  return { active: key, tabs: [...tabs, { key, hash, pinned: false, gen: 0, seen: true }] };
}
/** Đóng một tab. Đóng tab đang xem thì sang tab liền kề, hết thì về Bán hàng. */
export function closeTab(s: TabsState, key: string): TabsState {
  const i = s.tabs.findIndex((t) => t.key === key);
  if (i < 0 || s.tabs[i]!.pinned) return s;
  const tabs = s.tabs.filter((t) => t.key !== key);
  return { tabs, active: s.active === key ? (tabs[i - 1] ?? tabs[i])?.key ?? SALE_TAB : s.active };
}
/** Giữ Bán hàng và các tab ghim. */
export function closeAll(s: TabsState): TabsState {
  const tabs = s.tabs.filter((t) => t.pinned);
  return { tabs, active: tabs.some((t) => t.key === s.active) ? s.active : SALE_TAB };
}
/** Kéo thả: tab ghim đứng yên ở đầu, tab thường không chen vào cụm ghim. */
export function moveTab(s: TabsState, drag: string, drop: string): TabsState {
  const from = s.tabs.findIndex((t) => t.key === drag);
  if (drag === drop || from < 0 || s.tabs[from]!.pinned) return s;
  const tabs = [...s.tabs], [moved] = tabs.splice(from, 1), min = pins(tabs), at = drop === SALE_TAB ? min : tabs.findIndex((t) => t.key === drop);
  tabs.splice(Math.max(min, at < 0 ? tabs.length : at), 0, moved!);
  return { ...s, tabs };
}
export const hashOfTab = (s: TabsState, key: string): string => s.tabs.find((t) => t.key === key)?.hash ?? SALE_HASH;
