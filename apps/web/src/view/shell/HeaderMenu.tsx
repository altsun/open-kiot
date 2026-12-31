// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 04:58 AM Johnny Chu - Chu Hoàng Anh] L1-MENU-CON-TRO — chỉ phím Tab đi ra mới đóng khi mất con trỏ: màn vừa tải xong tự đặt con trỏ vào ô của nó (Tiền đầu ca) thì menu người dùng đang mở vẫn mở.
// [2027-01-01 12:24 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — mũi tên lên / xuống đi trong bảng, trái / phải sang nhóm bên cạnh; con trỏ ra khỏi menu hoặc bấm một mục thì đóng.
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW menu thả ở đầu trang (ADAPT open-pos@104b3075:react/src/features/sale/header/PosHeader.tsx, keepInViewport.ts): mở một menu thì menu kia đóng, bấm ra ngoài hoặc Esc thì đóng, Esc trả con trỏ về nút.
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

const EDGE = 8;
const items = (panel: HTMLElement | null) => [...(panel?.querySelectorAll<HTMLElement>('a, button:not(:disabled), select') ?? [])];

export function HeaderMenu({ label, title, fresh, here, open, onOpen, children }: { label: ReactNode; title?: string; /** Màn đang mở nằm trong nhóm này. */ here?: boolean; /** Có mục mới bên trong: nút đeo chấm, chữ này là lời giải thích. */ fresh?: string; open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) {
  const id = useId(), enter = useRef(false), tabbing = useRef(false);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) onOpen(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { onOpen(false); button.current?.focus(); } };
    document.addEventListener('click', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); };
  }, [open, onOpen]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const p = panel.current;
      if (!p) return;
      p.style.transform = '';
      const r = p.getBoundingClientRect(), room = document.documentElement.clientWidth;
      const shift = r.left < EDGE ? EDGE - r.left : r.right > room - EDGE ? Math.max(room - EDGE - r.right, EDGE - r.left) : 0;
      if (shift) p.style.transform = `translateX(${shift}px)`;
    };
    place();
    addEventListener('resize', place);
    const grow = new ResizeObserver(place); // mục quản trị về sau thì bảng rộng ra, phải đặt lại
    if (panel.current) grow.observe(panel.current);
    return () => { removeEventListener('resize', place); grow.disconnect(); };
  }, [open]);
  /** Mở bằng mũi tên xuống thì con trỏ vào mục đầu. */
  useEffect(() => { if (open && enter.current) items(panel.current)[0]?.focus(); enter.current = false; }, [open]);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') { tabbing.current = true; setTimeout(() => { tabbing.current = false; }); return; }
    const on = e.target as HTMLElement, atButton = on === button.current;
    if (!atButton && !on.matches('a, button')) return; // ô chọn trong bảng giữ phím mũi tên của nó
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const all = [...(root.current?.parentElement?.querySelectorAll<HTMLElement>(':scope > .ks-menu > .ks-menu-btn') ?? [])], next = all[(all.indexOf(button.current!) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
      if (all.length < 2 || !next) return;
      e.preventDefault(); next.focus(); if (open) next.click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (!open) { if (e.key === 'ArrowDown') { enter.current = true; onOpen(true); } return; }
    const all = items(panel.current), i = all.indexOf(on);
    all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : e.key === 'ArrowDown' ? (i + 1) % all.length : (i <= 0 ? all.length : i) - 1]?.focus();
  };
  return (
    <div className="ks-menu" ref={root} data-here={here || undefined} onKeyDown={keys} onBlur={(e) => { if (open && tabbing.current && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) onOpen(false); }}>
      <button ref={button} type="button" className="ks-menu-btn" title={fresh ?? title} data-new={fresh ? true : undefined} aria-expanded={open} aria-controls={id} onClick={() => onOpen(!open)}>{label}</button>
      <div id={id} ref={panel} className="ks-menu-panel" hidden={!open} onClick={(e) => { if ((e.target as HTMLElement).closest('a')) onOpen(false); }}>{children}</div>
    </div>
  );
}
