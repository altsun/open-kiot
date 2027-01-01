// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 01:27 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — CONTROLLER phím Tab trong hộp: hộp của lõi không giữ con trỏ, Tab ở nút cuối thì ra đầu trang phía sau. Ở đây vòng về đầu hộp, Shift+Tab ở đầu thì về cuối.
import { useEffect } from 'react';

const DIALOG = '[role="dialog"][aria-modal="true"]';
const STOP = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const shown = (e: Element) => e.getClientRects().length > 0;

function onTab(e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.defaultPrevented) return;
  const box = [...document.querySelectorAll<HTMLElement>(DIALOG)].filter(shown).at(-1);
  if (!box) return;
  const stops = [...box.querySelectorAll<HTMLElement>(STOP)].filter((x) => x.tabIndex >= 0 && shown(x));
  const first = stops[0], last = stops.at(-1), at = document.activeElement;
  if (!first || !last) return;
  const leave = !box.contains(at) || (e.shiftKey ? at === first || at === box : at === last);
  if (!leave) return;
  e.preventDefault();
  (e.shiftKey ? last : first).focus();
}
export function useDialogTab(): void {
  useEffect(() => { document.addEventListener('keydown', onTab); return () => document.removeEventListener('keydown', onTab); }, []);
}
