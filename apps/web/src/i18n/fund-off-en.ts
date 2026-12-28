// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L4-QUY-BAT — English strings (same keys as fund-off-vi.ts).
import type { fundOffVi } from './fund-off-vi';

export const fundOffEn: Record<keyof typeof fundOffVi, string> = {
  qb_title: 'The cash book is off',
  qb_hint: 'Past figures are kept; turn it on to continue. End-of-day deposits still go through Money transfer.',
  qb_hint_ask: 'Past figures are kept. Ask an administrator to turn it on. End-of-day deposits still go through Money transfer.',
  qb_transfer: 'Go to Money transfer',
  qb_on: 'Turn on the cash book',
  qb_on_text: 'The book reopens with all past figures, including sales made while it was off.',
  qb_on_yes: 'Turn on',
  qb_off: 'Turn off the cash book',
  qb_off_text: 'Nobody can view or record in this branch’s cash book until it is turned on again. Figures are kept.',
  qb_off_yes: 'Turn off',
};
