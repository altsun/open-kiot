// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — chữ của đơn online: dấu khách phản hồi, nguồn, giờ hẹn, nhật ký, yêu cầu, câu nhắn khách. Theo open-pos react/src/features/online/online.ts.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { ONLINE_MANUAL, onlineEditable } from '@open-kiot/retail-kernel';
import type { OnlineEvent, OnlineOrder, OnlineRequest } from './api';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Khoá chưa có chữ thì trả chính giá trị, không để lộ tên khoá. */
const word = (t: ShellT, key: string, raw: string): string => { const s = t(key); return s === key ? raw : s; };

export function feedbackText(o: Pick<OnlineOrder, 'unseen' | 'last_feedback'>, t: ShellT): string {
  if (o.unseen <= 0) return '';
  const head = word(t, `ol_f.${o.last_feedback ?? ''}`, t('ol_f_any'));
  return o.unseen > 1 ? `${head} (+${o.unseen - 1})` : head;
}
export const sourceText = (o: Pick<OnlineOrder, 'source' | 'page_name' | 'agent_name' | 'assigned_auto' | 'assigned_by_name'>, t: ShellT): string =>
  [o.source === ONLINE_MANUAL ? t('ol_manual') : o.source, o.page_name, o.agent_name, o.assigned_auto ? t('ol_auto_by', { name: o.assigned_by_name }) : ''].filter(Boolean).join(' · ');

export const localInput = (ms: number): string => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 16);
/** Giờ Việt Nam dạng 08:00 31/12. Không qua Intl: mẫu vi-VN đổi dấu ngày theo bản ICU. */
export const shortTime = (iso: string): string => { const s = localInput(Date.parse(iso)); return `${s.slice(11)} ${s.slice(8, 10)}/${s.slice(5, 7)}`; };
export const appointmentText = (at: string, note: string, t: ShellT): string => t('ol_appt', { at: shortTime(at) }) + (note.trim() ? ` — ${note.trim()}` : '');
/** Giờ hẹn còn ý nghĩa: đơn chưa rời cửa hàng. */
export const liveAppointment = (o: OnlineOrder): boolean => o.appointment_at !== null && onlineEditable(o.status);

/** Ô datetime-local (giờ Việt Nam) sang ISO; trống, sai hoặc không sau `now` thì báo khoá chữ. */
export function appointmentIso(local: string, now: number): { iso: string } | { error: 'ol_pick_time' | 'ol_time_past' } {
  const ms = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? Date.parse(`${local}:00+07:00`) : NaN;
  if (Number.isNaN(ms)) return { error: 'ol_pick_time' };
  return ms <= now ? { error: 'ol_time_past' } : { iso: new Date(ms).toISOString() };
}

export function requestText(r: Pick<OnlineRequest, 'kind' | 'payload'>, t: ShellT): string {
  if (r.kind === 'cancel') return t('ol_req_cancel', { reason: str(r.payload.reason) });
  const show = (k: string, v: unknown) => (k === 'lines' && Array.isArray(v) ? (v as { sku: string; qty: string }[]).map((l) => `${l.sku} × ${l.qty}`).join('; ') : String(v));
  return t('ol_req_update', { what: Object.entries(r.payload).map(([k, v]) => `${word(t, `ol_field.${k}`, k)}: ${show(k, v)}`).join(' · ') });
}
/** Một dòng nhật ký: ai làm gì. */
export function eventText(e: Pick<OnlineEvent, 'kind' | 'side' | 'data' | 'actor_name'>, t: ShellT): string {
  const who = e.side === 'bot' ? 'Bot' : e.actor_name || t('ol_shop'), d = e.data, note = str(d.reason) || str(d.text) || str(d.note), tail = note ? ` — ${note}` : '';
  if (e.kind === 'rescheduled' && str(d.at)) return `${who}: ${appointmentText(str(d.at), str(d.note), t)}`;
  if (e.kind === 'assigned') return `${who}: ${str(d.from) ? t('ol_moved', { from: str(d.from), to: str(d.to) }) : t(d.auto === true ? 'ol_auto_to' : 'ol_given', { to: str(d.to) })}${tail}`;
  if (e.kind === 'request_resolved') return `${who}: ${t(d.accepted ? 'ol_req_ok' : 'ol_req_no')}${tail}`;
  const head = word(t, `ol_e.${e.kind}`, e.kind), kind = str(d.kind);
  return `${who}: ${head}${e.kind === 'cancelled' && kind ? ` (${t(`ol_k.${kind}`)})` : ''}${tail}`;
}

/** Câu mẫu nhắn khách: không gõ tự do; câu hết hàng chọn mặt hàng trong đơn. Khách nhận tiếng Việt nên câu không theo ngôn ngữ của màn. */
export const NOTICES = [
  { key: 'prep', topic: 'info', item: false, text: () => 'Dạ shop đã nhận đơn và đang chuẩn bị hàng cho anh/chị ạ.' },
  { key: 'call', topic: 'info', item: false, text: () => 'Dạ shop gọi anh/chị chưa được, shop sẽ gọi lại sau ít phút ạ.' },
  { key: 'oos', topic: 'out_of_stock', item: true, text: (item: string) => `Dạ shop xin lỗi, sản phẩm ${item} hiện tạm hết hàng. Anh/chị có muốn đổi sang sản phẩm khác không ạ?` },
  { key: 'late', topic: 'delay', item: false, text: () => 'Dạ đơn của anh/chị sẽ giao chậm hơn dự kiến, shop xin lỗi và sẽ giao sớm nhất có thể ạ.' },
] as const;
/** Lý do gợi ý theo loại huỷ (khoá chữ). */
export const QUICK_REASONS = { customer: ['ol_r.mind', 'ol_r.mistake', 'ol_r.elsewhere'], bom: ['ol_r.no_answer', 'ol_r.refused', 'ol_r.address'], shop: ['ol_r.stock', 'ol_r.area'] } as const;
