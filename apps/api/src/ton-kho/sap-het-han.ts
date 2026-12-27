// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:34 PM Johnny Chu - Chu Hoàng Anh] L4-HAN-DUNG — hàng sắp hết hạn dùng của một kho hoặc chi nhánh (open-pos@104b3075 include/class-tgs-pos-expiring-products.php:21 tgs_pos_get_expiring_products). Chỉ đọc.
// [2026-12-27 11:30 PM Johnny Chu - Chu Hoàng Anh] L4-HCL — hàng thuộc nhóm chiến lược đứng trước, theo thứ tự nhóm, rồi theo tên.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { expiryEntries, expirySummary, noLotQty, unitPriceOf, wholeDong } from '@open-kiot/retail-kernel';
import { loadItemHeads } from '../ban-hang/nap.js';
import { sumQty } from '../chuyen-kho/nap.js';
import { today } from '../quy/nap.js';
import { doc, get, mo, noi } from './chung.js';
import { dongLo } from './lo-doc.js';
import { tenHang, tonHienTai } from './nap.js';
import { nhomChienLuoc } from './nhom-chien-luoc.js';

export const sapHetHanAction = defineAction({
  id: 'kiot.expiring-goods.list', title: 'Hàng sắp hết hạn dùng', ...doc, expose: get('sap-het-han'),
  input: z.object({ ...noi, days: z.coerce.number().int().min(0).max(365).default(0).describe('Còn hạn từ chừng này ngày trở xuống, gồm cả hàng đã quá hạn; 0 = không giới hạn'),
    hsd_filter: z.enum(['all', 'has_hsd']).default('all').describe('all = kèm hàng không có hạn dùng') }),
  output: z.object({ khos: z.array(z.string()), days_filter: z.number(), hsd_filter: z.enum(['all', 'has_hsd']), summary: z.object({ total_products: z.number(), total_entries: z.number(), total_qty: z.string() }),
    products: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), sale_price: z.string(), total_qty: z.string(), actual_stock: z.string(), max_qty: z.string().nullable(),
      earliest_exp_date: z.string().nullable(), min_days_remaining: z.number().nullable(), strategic_group: z.object({ code: z.string(), label: z.string() }).nullable(), entries: z.array(z.object({ lot_no: z.string(), exp_date: z.string().nullable(), quantity: z.string(), days_remaining: z.number().nullable() })) })) }),
  async handler(ctx, i) {
    const { tx, t, v } = await mo(ctx, i), ngay = today(), ton = await tonHienTai(tx, v), lo = await dongLo(tx, v), ids = [...new Set([...ton, ...lo].map((r) => r.item_id))];
    const ten = await tenHang(tx, t, ids), heads = await loadItemHeads(tx, t, ids, v.khos[0] ?? ''), cl = await nhomChienLuoc(tx, t, ids), thu = (id: string) => cl.get(id)?.order ?? Infinity;
    const products = ids.flatMap((id) => {
      const lots = lo.filter((r) => r.item_id === id), cua = ton.filter((r) => r.item_id === id), max = cua.flatMap((r) => (r.max === null ? [] : [r.max])), h = ten.get(id)!, gia = heads.get(id), g = cl.get(id);
      // phần không lô tính từng kho: kho này âm không bù cho kho kia
      const khong = sumQty(v.khos.map((k) => noLotQty(cua.find((r) => r.kho === k)?.qty ?? '0', lots.filter((l) => l.kho === k).map((l) => ({ lotId: l.lot_id, qty: l.qty })))).filter((q) => !q.startsWith('-')));
      const entries = expiryEntries(lots.map((l) => ({ lotNo: l.lot_no, expDate: l.exp_date, qty: l.qty })), khong, ngay, { days: i.days, datedOnly: i.hsd_filter === 'has_hsd' });
      if (!entries.length) return [];
      const s = expirySummary(entries);
      return [{ item_id: id, sku: h.sku, name: h.name, unit: h.unit, sale_price: wholeDong(gia ? unitPriceOf(gia, h.unit) : null), total_qty: s.totalQty, actual_stock: sumQty(cua.map((r) => r.qty)), max_qty: max.length ? sumQty(max) : null,
        earliest_exp_date: s.earliest, min_days_remaining: s.minDays, strategic_group: g ? { code: g.code, label: g.label } : null, entries: entries.map((e) => ({ lot_no: e.lotNo, exp_date: e.expDate, quantity: e.qty, days_remaining: e.daysLeft })) }];
    }).sort((a, b) => (thu(a.item_id) === thu(b.item_id) ? 0 : thu(a.item_id) - thu(b.item_id)) || a.name.localeCompare(b.name, 'vi') || (a.sku < b.sku ? -1 : 1));
    return { khos: v.khos, days_filter: i.days, hsd_filter: i.hsd_filter, summary: { total_products: products.length, total_entries: products.reduce((n, p) => n + p.entries.length, 0), total_qty: sumQty(products.map((p) => p.total_qty)) }, products };
  },
});
