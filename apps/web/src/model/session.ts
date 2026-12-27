// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-26 11:59 PM Johnny Chu - Chu Hoàng Anh] SR-K1B — phiên đăng nhập của web Kiot, phần thuần (không React): màn đăng nhập / đổi mật khẩu là của lõi (@bizcity/web-shell auth-screen),
//   Kiot chỉ quyết khung nào hiện và gắn vé vào mỗi lần gọi. Vé truy cập chỉ ở bộ nhớ; vé làm mới ở cookie HttpOnly do máy chủ đặt.
//   Gọi bị 401 (vé hết hạn) ⇒ làm mới MỘT lần rồi gọi lại; làm mới hỏng ⇒ về màn đăng nhập. Gọi core.auth.* không tự làm mới (tránh vòng lặp).
import type { Call } from '@bizcity/web-shell/components';
import type { KeyedCall } from './http';
import { nextAfterSignIn, type LoginResult } from '@bizcity/web-shell/auth-model';

export type Stage =
  | { kind: 'checking' }
  | { kind: 'signin' }
  | { kind: 'change-password'; login: LoginResult }
  | { kind: 'app'; login: LoginResult };

/** Khung kế tiếp sau khi có kết quả đăng nhập (mật khẩu tạm ⇒ bắt đổi trước khi vào app). */
export function stageAfter(r: LoginResult): Stage {
  return nextAfterSignIn(r) === 'change-password' ? { kind: 'change-password', login: r } : { kind: 'app', login: r };
}

/** Vì sao bị đưa về màn đăng nhập: lý do máy chủ trả khi từ chối làm mới vé; không tới được máy chủ thì NETWORK. */
export function expelReason(why: unknown): string {
  const x = why as { status?: number; code?: string; details?: { reason?: string } } | null;
  return x?.details?.reason ?? (x?.status || x?.code ? String(x.code ?? x.status) : 'NETWORK');
}

const isUnauthorized = (e: unknown) => {
  const x = e as { status?: number; code?: string } | null;
  return x?.status === 401 || x?.code === 'UNAUTHORIZED';
};

/** Có vé mới làm được, nên hết vé thì làm mới như mọi lần gọi khác. Đăng nhập và làm mới thì không (tránh vòng lặp). */
const NEEDS_TICKET = new Set(['core.auth.me', 'core.auth.logout', 'core.auth.change-password']);
/** 401 kèm lý do là câu trả lời thật (mật khẩu hiện tại sai), không phải vé hết hạn. */
const isExpired = (id: string, e: unknown) => isUnauthorized(e) && (!id.startsWith('core.auth.')
  || (NEEDS_TICKET.has(id) && (e as { details?: { reason?: string } }).details?.reason !== 'AUTH_INVALID_CREDENTIALS'));

export interface SessionCallOptions {
  /** Dựng hàm gọi có vé (null = chưa đăng nhập). */
  makeCall: (token: string | null) => KeyedCall;
  getToken: () => string | null;
  /** Làm mới bằng cookie; trả null khi không làm mới được. */
  refresh: (failed: (e: unknown) => void) => Promise<LoginResult | null>;
  onToken: (r: LoginResult) => void;
  /** Đưa về màn đăng nhập; `id` là lời gọi châm ngòi, `why` là lỗi của lần làm mới. */
  onExpired: (id: string, why: unknown) => void;
}

/** Hàm gọi cho cả app: gắn vé hiện hành; 401 ⇒ làm mới một lần rồi gọi lại. */
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — chuyển tiếp khoá chống trùng + hạn chờ: gọi lại sau khi làm mới vé vẫn là ĐÚNG khoá cũ (trước đây mỗi lần gọi một khoá mới)
// [2026-12-27 05:36 PM Johnny Chu - Chu Hoàng Anh] L1-PHIEN — vé làm mới chỉ dùng được một lần, dùng lại là lõi thu hồi cả phiên. Nhiều lần gọi cùng hết vé phải chờ chung MỘT lần làm mới.
export function createSessionCall(o: SessionCallOptions): KeyedCall {
  let renewing: Promise<LoginResult | null> | null = null, why: unknown = null;
  const renew = () => (renewing ??= o.refresh((e) => { why = e; }).then((r) => { if (r) o.onToken(r); return r; }).finally(() => { renewing = null; }));
  return async (id, input, opts) => {
    const used = o.getToken();
    try {
      return await o.makeCall(used)(id, input, opts);
    } catch (e) {
      if (!isExpired(id, e)) throw e;
      const now = o.getToken();
      if (now && now !== used) return o.makeCall(now)(id, input, opts); // lần gọi khác vừa làm mới xong
      const r = await renew().catch(() => null);
      if (!r) { o.onExpired(id, why); throw e; }
      return o.makeCall(r.accessToken)(id, input, opts);
    }
  };
}

/** Các cửa sổ dùng chung một cookie: xếp hàng để cửa sổ sau gửi vé làm mới vừa nhận, không gửi lại vé cũ. Trình duyệt không có khoá (http ngoài localhost) thì chạy thẳng. */
export const inTurn = <T>(work: () => Promise<T>, locks: LockManager | undefined = globalThis.navigator?.locks): Promise<T> =>
  (locks ? locks.request('open-kiot:lam-moi-ve', work) as Promise<T> : work());

/** Khôi phục phiên khi mở / tải lại trang: cookie còn hạn ⇒ vé mới; không ⇒ null (hiện màn đăng nhập). */
export async function restore(call: Call, failed?: (e: unknown) => void): Promise<LoginResult | null> {
  try { return (await inTurn(() => call('core.auth.refresh', {}))) as LoginResult; } catch (e) { failed?.(e); return null; }
}
