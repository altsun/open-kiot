// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:42 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — trừ tồn của một đơn ở mọi kho nó xuất, một lượt theo thứ tự (kho, mặt hàng).
import { Errors } from '@bizcity/platform/core/errors';
import type { QuotedLine } from '@open-kiot/retail-kernel';
import { takeStock, type StockPolicy } from '../ban-hang/ghi.js';
import type { QuayBan, Tx } from '../ban-hang/nap.js';
import { canTru, chanKhoQuaSai } from './kho.js';
import { chanQuaHoaDon } from '../ton-hoa-don/chan.js';

export async function truDon(tx: Tx, t: string, quay: QuayBan, lines: readonly QuotedLine[], policy: StockPolicy): Promise<void> {
  if (quay.qua && lines.some((l) => l.isGift)) chanKhoQuaSai(quay.qua, quay.chiNhanh);
  for (const [kho, needs] of canTru(quay, lines)) {
    try { await takeStock(tx, t, kho, needs, policy); } catch (e) {
      const d = (e as { details?: { code?: string } }).details;
      if (kho === quay.kho || d?.code !== 'STOCK_INSUFFICIENT') throw e;
      throw Errors.conflict(`Kho quà ${kho} không đủ hàng tặng: chuyển thêm từ kho bán sang`, { ...d, gift: true });
    }
  }
  await chanQuaHoaDon(tx, t, quay, lines); // L4-TON-Z — mặc định tắt
}
