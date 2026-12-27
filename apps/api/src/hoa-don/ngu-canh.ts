// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — giao dịch riêng cho phần chạy ngoài lệnh của người dùng.
import { db } from '@bizcity/platform/db/client';
import type { Tx } from '../ban-hang/nap.js';

export const inTx = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => db.transaction().execute((trx) => fn(trx as unknown as Tx));
