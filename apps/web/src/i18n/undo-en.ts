// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — English strings (same keys as undo-vi.ts).
import type { undoVi } from './undo-vi';

export const undoEn: Record<keyof typeof undoVi, string> = {
  cl_unship: 'Back to pending',
  cl_unship_text: 'The slip waits for shipping approval again and the goods return to the sender stock.',
  cl_restore: 'Restore slip',
  cl_restore_text: 'All goods on the slip are received: the sender stock goes down and this branch stock goes up.',
  cl_clear: 'Cancel all pending requests',
  cl_clear_text: 'Cancels every pending request made by branch {cn}, including earlier days. Approved requests and slips stay.',
  cl_clear_reason: 'Reason (at least 5 characters)',
  cl_cleared: 'Cancelled {n} pending requests.',
};
