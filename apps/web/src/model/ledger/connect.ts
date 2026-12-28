// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] P4-3 — MODEL nối Open Kế toán (kiot.ke-toan.noi). Khoá API chỉ đi một chiều tới máy chủ: không vào trạng thái màn, địa chỉ trang, bộ nhớ trình duyệt hay câu lỗi.
import type { KeyedCall } from '../http';

export interface LedgerState { connected: boolean; base_url: string | null; remote_tenant: string | null; paused_at: string | null; cash_diff_journal: boolean }
export interface ConnectForm { base_url: string; remote_tenant: string }
/** Mã lỗi thiếu ô nhập; chữ hiển thị do view chọn. */
export type FormProblem = 'url' | 'tenant' | 'key' | 'misplaced';
export interface ConnectFailure { message: string; code: string; /** Máy chủ không trả lời: có thể đã lưu. */ unsure: boolean }

const originOf = (url: string): string | null => { try { return new URL(url.trim()).origin; } catch { return null; } };

/** Khoá đang lưu chỉ dùng lại được với đúng địa chỉ đang nối; máy chủ cũng chặn như vậy. */
export const keepsSavedKey = (s: LedgerState, f: ConnectForm): boolean => s.connected && s.base_url !== null && originOf(f.base_url) === s.base_url;

/** Dạng khoá API của Open Kế toán, dùng để nhận ra khoá dán nhầm ô. */
export const looksLikeKey = (v: string): boolean => /kt_[\w-]{20}/.test(v);

export function formProblem(s: LedgerState, f: ConnectForm, hasKey: boolean): FormProblem | null {
  if (looksLikeKey(f.base_url) || looksLikeKey(f.remote_tenant)) return 'misplaced';
  if (!originOf(f.base_url)) return 'url';
  if (!f.remote_tenant.trim()) return 'tenant';
  return hasKey || keepsSavedKey(s, f) ? null : 'key';
}
export const connectBody = (f: ConnectForm, key: string): Record<string, unknown> => ({ base_url: f.base_url.trim(), remote_tenant: f.remote_tenant.trim(), ...(key ? { api_key: key } : {}) });

/** Câu lỗi để hiện: che khoá nếu câu của máy chủ, máy chủ trung gian hay trình duyệt có lặp lại nó. Lỗi gốc (có thể kèm nội dung đã gửi) không được giữ lại. */
export function failureOf(e: unknown, key: string): ConnectFailure {
  const x = (e ?? {}) as { message?: unknown; code?: unknown; status?: unknown };
  const clean = (v: unknown) => { const t = typeof v === 'string' ? v : ''; return key ? t.replaceAll(key, '***') : t; };
  return { message: clean(x.message), code: clean(x.code), unsure: typeof x.status !== 'number' };
}

export const ledgerApi = (call: KeyedCall) => ({
  state: (): Promise<LedgerState> => call('kiot.ke-toan.get', {}, { timeoutMs: 10_000 }),
  /** Máy chủ hỏi Open Kế toán trong lúc chờ (tối đa 10 giây) nên hạn ở đây dài hơn. */
  connect: (f: ConnectForm, key: string): Promise<LedgerState> => call('kiot.ke-toan.noi', connectBody(f, key), { timeoutMs: 20_000 }),
  setCashDiff: (on: boolean): Promise<LedgerState> => call('kiot.ke-toan.lech-ket.set', { cash_diff_journal: on }, { timeoutMs: 10_000 }),
});
