// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — MODEL thuần: lỗi do tệp màn của bản cũ không còn trên máy chủ thì tự tải lại một lần (ADAPT open-pos@104b3075:react/src/app/staleChunk.ts).
const KEY = 'open-kiot:tai-lai-ban-moi';
const WINDOW_MS = 30_000;
const PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
  /Loading (CSS )?chunk [\w-]+ failed/i,
  /ChunkLoadError/i,
];

export const isStaleChunk = (error: unknown): boolean => {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return PATTERNS.some((p) => p.test(text));
};

/** Trả false khi vừa tải lại chưa tới 30 giây: không tải lại nữa (tránh vòng lặp), để màn lỗi hiện ra. */
export function reloadForNewVersion(reload: () => void = () => location.reload(), now = Date.now(), store: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): boolean {
  try {
    const at = Number(store.getItem(KEY) ?? 0);
    if (at > 0 && now - at < WINDOW_MS) return false;
    store.setItem(KEY, String(now));
  } catch { return false; } // không ghi được dấu chống lặp ⇒ không tự tải lại, thu ngân bấm nút
  reload();
  return true;
}
