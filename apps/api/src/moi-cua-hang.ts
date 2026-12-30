// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — hỏi "cửa hàng nào có việc đến hạn" trước khi biết cửa hàng. Từ lõi 0.9.18, phiên chưa gắn doanh nghiệp đọc ra 0 dòng (không lỗi),
//   nên vòng nền sẽ đứng im. Chỉ câu hỏi đó chạy trong phạm vi hệ thống, có lý do riêng và được đếm; việc của từng cửa hàng vẫn chạy trong ngữ cảnh cửa hàng đó.
import { db } from '@bizcity/platform/db/client';
import { registerSystemScopeReason, withSystemScope } from '@bizcity/platform/core/security/system-scope';
import type { Tx } from './ban-hang/nap.js';

/** Vòng nền tìm cửa hàng có việc chờ (gửi Kế toán, kéo về, hoá đơn, thư, Zalo). */
export const DUE_WORK = registerSystemScopeReason('app:kiot.due-work');
/** Lệnh trên máy chủ liệt kê / tự kiểm kết nối của mọi cửa hàng. */
export const CONNECTION_CHECK = registerSystemScopeReason('app:kiot.connection-check');

/** Chạy MỘT câu đọc trên mọi cửa hàng. Không ghi gì ở đây: biết cửa hàng rồi thì vào ngữ cảnh của cửa hàng đó. */
export const acrossShops = <T>(reason: typeof DUE_WORK | typeof CONNECTION_CHECK, read: (tx: Tx) => Promise<T>): Promise<T> => withSystemScope(db, reason, (trx) => read(trx as unknown as Tx));
