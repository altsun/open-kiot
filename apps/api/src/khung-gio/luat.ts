// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — cổng khung giờ trước khi ra đơn. Áp cho đơn bán và đơn mới của đổi hàng; không áp cho trả hàng, thu nợ, tiền QR về (open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-order.php:266-278 là chỗ duy nhất gọi).
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { AppError } from '@bizcity/platform/core/errors';
import { DEFAULT_SALE_WINDOW, inSaleWindow, type SaleWindow } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { announceBlocked } from './bao-chan.js';

type Env = Record<string, string | undefined>;
/** Chi nhánh chưa đặt thì theo mặc định. Máy chạy thử đặt KIOT_BAN_CA_NGAY=1 để test không phụ thuộc giờ chạy; bản chạy thật bỏ qua biến này. */
export const windowOf = (saved: SaleWindow | undefined, env: Env = process.env): SaleWindow =>
  saved ?? (env.NODE_ENV !== 'production' && env.KIOT_BAN_CA_NGAY === '1' ? { open: '00:00', close: '00:00' } : DEFAULT_SALE_WINDOW);
/** Giờ Việt Nam dạng HH:MM. */
export const vnTime = (at: Date): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

export function checkWindow(w: SaleWindow, at: Date): void {
  const now = vnTime(at);
  if (inSaleWindow(now, w)) return;
  throw new AppError('FORBIDDEN', `Ngoài khung giờ bán hàng (${w.open} – ${w.close}). Bây giờ là ${now} nên không ra đơn được`, 403, { code: 'SALE_WINDOW_CLOSED', open: w.open, close: w.close, now });
}
export async function assertSaleWindow(ctx: Pick<ActionContext, 'data' | 'tenant' | 'actor'>, quay: { chiNhanh: string; code: string }): Promise<void> {
  const r = await sql<SaleWindow>`SELECT open, close FROM kiot_khung_gio WHERE tenant_id = ${ctx.tenant.id}::bigint AND chi_nhanh = ${quay.chiNhanh}`.execute(ctx.data.tx as unknown as Tx);
  const w = windowOf(r.rows[0]), at = new Date();
  try { checkWindow(w, at); } catch (e) { // [2026-12-28 01:46 AM Johnny Chu - Chu Hoàng Anh] L3-BAO-CHAN
    void announceBlocked(ctx, { branch: quay.chiNhanh, counter: quay.code, reason: 'hours', open: w.open, close: w.close, now: vnTime(at), date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(at) });
    throw e;
  }
}
