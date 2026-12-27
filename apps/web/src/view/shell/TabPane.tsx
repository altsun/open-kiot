// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:55 PM Johnny Chu - Chu Hoàng Anh] L1-TAB — VIEW khung các tab đang mở (PageTabHost của OpenPOS): tab ẩn vẫn sống nên bộ lọc, ô đang gõ, chỗ đang cuộn không mất. Nội dung tab ẩn được tháo khỏi trang, chỉ tab đang xem nằm trong DOM.
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OwnTabContext } from '../../controller/shell/usePageTabs';

export function TabPane({ tab, shown, children }: { tab: string; shown: boolean; children: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  const [box] = useState(() => document.createElement('div'));
  const [was, setWas] = useState(shown), [turn, setTurn] = useState(0);
  if (was !== shown) { setWas(shown); if (shown) setTurn(turn + 1); }
  const own = useMemo(() => ({ key: tab, turn, shown }), [tab, turn, shown]);
  return (
    <>
      <Attach box={box} slot={slot} shown={shown} />
      <div ref={slot} />
      {createPortal(<OwnTabContext.Provider value={own}>{children}</OwnTabContext.Provider>, box)}
    </>
  );
}

/** Phần tử đứng trước nội dung tab để gắn vào trang trước khi trang con chạy hiệu ứng của nó (đặt con trỏ, đo kích thước). */
function Attach({ box, slot, shown }: { box: HTMLElement; slot: { current: HTMLElement | null }; shown: boolean }) {
  useLayoutEffect(() => {
    if (!shown) return;
    const scrolled = marks.get(box) ?? [];
    slot.current!.append(box);
    for (const [el, top] of scrolled) el.scrollTop = top; // tháo khỏi trang thì trình duyệt quên chỗ đang cuộn
    return () => {
      marks.set(box, [...box.querySelectorAll('*')].filter((el) => el.scrollTop > 0).map((el) => [el, el.scrollTop] as const));
      box.remove();
    };
  }, [box, slot, shown]);
  return null;
}
const marks = new WeakMap<HTMLElement, (readonly [Element, number])[]>();
