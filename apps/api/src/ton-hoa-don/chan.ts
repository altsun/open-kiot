// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — dòng lên hoá đơn chỉ bán được phần tồn có hoá đơn; dòng không gửi thuế (quà bill Z, mã không khai thuế) lấy từ tồn tổng.
//   Port open-ketoan@e387cf7f4:modules/pos/api/domain/stock.ts:52-64 (typedShortages) và order-service.ts:201-212 (kiểm từng kho, cả kho quà), order-service.ts:323-328 (dòng không lên hoá đơn là dòng Z). Tắt công tắc, chưa có số hoặc số hết hạn ⇒ cho bán.
import { Errors } from '@bizcity/platform/core/errors';
import { SCALE, fromScaled, stockNeeds, toScaled, type QuotedLine } from '@open-kiot/retail-kernel';
import type { QuayBan, Tx } from '../ban-hang/nap.js';
import { khoCua } from '../kho-qua/kho.js';
import { dangBat, tonHoaDon } from './so.js';

const Q = (v: string) => toScaled(v, SCALE.qty), so = (v: bigint) => fromScaled(v < 0n ? 0n : v, SCALE.qty).replace(/\.?0+$/, '') || '0';

/** Gọi NGAY SAU khi trừ tồn: dòng số dư đang bị khoá nên quầy khác bán cùng mặt hàng phải chờ, và đọc được số sau đơn này. */
export async function chanQuaHoaDon(tx: Tx, t: string, quay: QuayBan, lines: readonly QuotedLine[]): Promise<void> {
  if (!(await dangBat(tx, t, quay.chiNhanh))) return;
  for (const kho of [...new Set(lines.map((l) => khoCua(quay, l)))].sort()) {
    const o = lines.filter((l) => khoCua(quay, l) === kho), tat = stockNeeds(o), thuong = stockNeeds(o.filter((l) => l.sendTax));
    const ton = await tonHoaDon(tx, t, kho, [...thuong.keys()]), thieu = [];
    for (const [id, can] of thuong) {
      const s = ton.get(id);
      if (!s) continue;
      const truoc = Q(s.co) + Q(tat.get(id)!); // tồn đã trừ cả đơn này: cộng lại để so như trước khi bán
      if (Q(can) > truoc) thieu.push({ item_id: id, sku: s.sku, need: so(Q(can)), available: so(truoc), z: so(Q(s.z)), at: s.luc.toISOString() });
    }
    if (!thieu.length) continue;
    const cau = thieu.map((x) => `${x.sku} cần ${x.need}, tồn có hoá đơn ${x.available}${x.z === '0' ? '' : ` (còn ${x.z} không hoá đơn: hàng bán phải có hoá đơn đầu vào)`}`).join('; ');
    throw Errors.conflict(`Bán quá tồn có hoá đơn: ${cau}`, { code: 'INVOICED_STOCK_SHORT', kho, items: thieu });
  }
}
