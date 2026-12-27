// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:55 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — MODEL thuần: mã lỗi trả hàng ⇒ câu cho người đứng quầy. ADAPT open-pos@104b3075:react/src/features/returns/returnErrors.ts. Mã không ở đây dùng câu chung của quầy.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { errorCode, type ServerError } from '../sale/attempt';
import { cashierError, type CashierError } from '../sale/errors';
import type { Fmt } from '../sale/money';

/** Mã có một câu; mã có nhiều nguyên nhân thì câu ở `err.<MÃ>.<nguyên nhân>`. */
const ONE = ['RETURN_TAX_INVOICE', 'RETURN_NO_BAD_KHO', 'RETURN_BAD_KHO_SELLS', 'RETURN_CONDITION', 'RETURN_REQUEST_MISMATCH', 'RETURN_REQUEST_NOT_NEEDED', 'RETURN_REQUEST_REASON'];
const MANY: Readonly<Record<string, { by: string; causes: readonly string[] }>> = {
  RETURN_OTHER_SHOP: { by: 'cause', causes: ['OFF', 'TAX_CODE_MISSING', 'TAX_CODE_DIFFERENT'] },
  RETURN_REQUEST_STATE: { by: 'status', causes: ['pending', 'approved', 'rejected', 'used'] },
  RETURN_REQUEST_OPEN: { by: 'status', causes: ['pending', 'approved'] },
};

/** Lỗi lúc lập phiếu trả hoặc gửi yêu cầu duyệt. */
export function returnError(err: unknown, t: ShellT, f: Fmt = {}): CashierError {
  const code = errorCode(err), d = ((err ?? {}) as ServerError).details ?? {}, many = MANY[code];
  const cause = many ? String((d as Record<string, unknown>)[many.by] ?? '') : '';
  if (many?.causes.includes(cause)) return { code, title: t(`err.${code}.${cause}`, { shop: String((d as Record<string, unknown>).sale_branch || '') || t('ra_common') }), lineKeys: [] };
  if (ONE.includes(code)) return { code, title: t(`err.${code}`), lineKeys: [] };
  return cashierError(err, [], t, f);
}
/** Lỗi lúc tải danh sách, đơn hoặc phiếu: mất mạng thì nói rõ phải chờ có mạng mới hoàn được. */
export function returnLoadError(err: unknown, t: ShellT, f: Fmt = {}): CashierError {
  return errorCode(err) === 'NETWORK_ERROR' ? { code: 'NETWORK_ERROR', title: t('return_offline'), lineKeys: [] } : returnError(err, t, f);
}
