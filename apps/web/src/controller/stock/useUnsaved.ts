// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — CONTROLLER chặn mất phần đang soạn: tải lại hoặc đóng trang thì trình duyệt hỏi, bấm sang màn khác thì màn tự hỏi. Tách từ useShelf.
import { useEffect } from 'react';
import { useTabDirty, useTabShown } from '../shell/usePageTabs';

export function useUnsaved(dirty: boolean) {
  useTabDirty(dirty); // đóng tab trang thì hỏi lại
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [dirty]);
}
/** Đang có thay đổi chưa lưu mà bấm sang màn khác trong ứng dụng thì giữ lại để hỏi. */
export function useLeaveGuard(on: boolean, ask: (go: () => void) => void) {
  const shown = useTabShown(); // tab ẩn không chặn bấm ở trang khác
  useEffect(() => {
    if (!on || !shown) return;
    const stop = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a) return;
      e.preventDefault(); e.stopPropagation();
      ask(() => { location.hash = a.getAttribute('href')!; });
    };
    document.addEventListener('click', stop, true);
    return () => document.removeEventListener('click', stop, true);
  });
}
