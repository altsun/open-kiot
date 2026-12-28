// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:47 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-TRA-LOI — VIEW câu báo chung của một lần gửi (useSend): chưa rõ kết quả thì nhắc Gửi lại, không hiện câu lỗi mạng của giỏ hàng.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { cashierError, type CashierError } from '../model/sale/errors';
import type { Fmt } from '../model/sale/money';

export function sendNote(s: { error: unknown; held: unknown; expired: boolean }, t: ShellT, f: Fmt, explain: (err: unknown) => CashierError = (err) => cashierError(err, [], t, f)): string | null {
  if (s.held) return t('send_unsure');
  if (!s.error) return s.expired ? t('send_expired') : null;
  const e = explain(s.error);
  return [e.title, e.hint].filter(Boolean).join('. ');
}
