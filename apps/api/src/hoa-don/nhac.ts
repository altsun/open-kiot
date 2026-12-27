// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:18 PM Johnny Chu - Chu Hoàng Anh] P5-NHAC — nhắc chứng từ hôm nay chưa có hoá đơn: mỗi giờ từ 08 tới 22 giờ, bỏ chứng từ lập trong 15 phút gần nhất, chỉ đếm và báo, không gửi gì đi. PORT open-pos@104b3075:functions/class-tgs-pos-cron-api.php:185-372. Khác hệ cũ: đồng hồ, chống trùng và chuông là của lõi, không có địa chỉ công khai để gọi; chưa gửi ra Zalo.
import { registerSubscribers, type SubscriberContext } from '@bizcity/platform/core/events';
import { defineSchedule, type ScheduleRun } from '@bizcity/platform/core/jobs';
import { sendNotification } from '@bizcity/platform/core/notify';
import type { Tx } from '../ban-hang/nap.js';
import { unfinishedOf, type Unfinished } from './doc.js';
import { issuerOf } from './xem-truoc.js';

export const FROM_HOUR = 8, TO_HOUR = 22, GRACE_MINUTES = 15;
const SHOWN = 5;
const vnDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const parts = (x: Omit<Unfinished, 'branch'>) => [x.failed && `${x.failed} lỗi`, x.pending && `${x.pending} chưa gửi`].filter(Boolean).join(', ');

/** Câu báo: tổng ở tiêu đề, từng chi nhánh ở dòng dưới. Chỉ có số đếm, không có tên khách hay tiền. null = không có gì để nhắc. */
export function reminderText(rows: readonly Unfinished[], hour: number): { title: string; body: string } | null {
  const sum = rows.reduce((a, r) => ({ failed: a.failed + r.failed, pending: a.pending + r.pending }), { failed: 0, pending: 0 }), n = sum.failed + sum.pending;
  if (!n) return null;
  const lines = rows.slice(0, SHOWN).map((r) => `${r.branch || 'Quầy chưa khai chi nhánh'}: ${parts(r)}`), more = rows.length - SHOWN;
  return { title: `Còn ${n} chứng từ hôm nay chưa có hoá đơn (${parts(sum)})`, body: [`Lúc ${hour} giờ`, ...lines, ...(more > 0 ? [`và ${more} chi nhánh khác`] : [])].join(' · ') };
}

/** `now` chỉ để ca kiểm đặt giờ. */
export async function remindUnsent(ctx: Pick<SubscriberContext, 'tx' | 'tenantId'>, run: Pick<ScheduleRun, 'date' | 'hour' | 'kind'>, now = new Date()): Promise<string | null> {
  const today = vnDate(now), tx = ctx.tx as unknown as Tx;
  if (run.date !== today || (run.kind === 'clock' && (run.hour < FROM_HOUR || run.hour > TO_HOUR))) return null; // lượt cũ giao muộn sang ngày khác thì bỏ
  if ((await issuerOf(tx, ctx.tenantId)) !== 'kiot') return null;
  const text = reminderText(await unfinishedOf(tx, ctx.tenantId, today, new Date(now.getTime() - GRACE_MINUTES * 60_000)), run.hour);
  if (!text) return null;
  return sendNotification(ctx.tx, ctx.tenantId, 'kiot.einvoice-reminder', { to: { permission: 'kiot:hoa-don-lap' }, ...text, link: '/gui-thue', dedupeKey: `${today}T${String(run.hour).padStart(2, '0')}` });
}

const schedule = defineSchedule({ id: 'kiot.einvoice-reminder', module: 'kiot', every: 'hourly', label: 'Nhắc chứng từ chưa có hoá đơn', handle: async (ctx, run) => { await remindUnsent(ctx, run); } });
export const registerEinvoiceReminder = (): void => registerSubscribers([schedule]);
