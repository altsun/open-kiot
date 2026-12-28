// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:46 AM Johnny Chu - Chu Hoàng Anh] L3-BAO-CHAN — đơn bị chặn vì ngoài khung giờ thì phát sự kiện và báo chuông cho người quản cấu hình. ADAPT open-pos@104b3075:includes/class-tgs-pos-sale-guard.php:139-155 (tgs_pos_sale_blocked, nơi nghe là nhóm Zalo).
import { db } from '@bizcity/platform/db/client';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { defineSubscriber, emitEvent, registerSubscribers } from '@bizcity/platform/core/events';
import { sendNotification } from '@bizcity/platform/core/notify';

export const SALE_BLOCKED = 'kiot.sale.blocked';
export interface BlockedSale { branch: string; counter: string; reason: 'hours'; open: string; close: string; now: string; date: string }

/**
 * Lệnh bán sẽ lùi giao dịch của nó, nên sự kiện phải đi bằng giao dịch riêng. Không chờ: người bán nhận câu báo ngay, và lệnh bán không giữ hai kết nối cùng lúc.
 * Ghi hỏng thì chỉ mất lần báo này; lần chặn vẫn có trong nhật ký thao tác.
 */
export function announceBlocked(ctx: Pick<ActionContext, 'tenant' | 'actor'>, b: BlockedSale): Promise<void> {
  return db.transaction().execute(async (tx) => { await emitEvent(tx, { tenantId: ctx.tenant.id, type: SALE_BLOCKED, subject: `kiot.branch:${b.branch}`, source: 'kiot', actor: { kind: ctx.actor.kind, id: ctx.actor.id }, data: { ...b } }); })
    .catch((e: unknown) => { console.error('Không phát được sự kiện đơn bị chặn:', e instanceof Error ? e.message : e); });
}

/** Mỗi chi nhánh một chuông trong một giờ: quầy bấm lại nhiều lần không làm đầy hộp báo. */
const notice = defineSubscriber({
  id: 'kiot.sale-blocked-notice', module: 'kiot', on: [SALE_BLOCKED],
  async handle(ctx, e) {
    const b = e.data as unknown as BlockedSale;
    await sendNotification(ctx.tx, ctx.tenantId, 'kiot.sale-blocked', { to: { permission: 'kiot:cau-hinh-sua' }, title: `${b.branch ? `Chi nhánh ${b.branch}` : 'Cửa hàng'}: có đơn bị chặn ngoài khung giờ bán`,
      body: `Lúc ${b.now} · Quầy ${b.counter} · Khung giờ ${b.open} – ${b.close}`, link: '/thiet-lap/khung-gio', dedupeKey: `${b.branch}|${b.date}T${b.now.slice(0, 2)}` });
  },
});
export const registerSaleBlockedNotice = (): void => registerSubscribers([notice]);
