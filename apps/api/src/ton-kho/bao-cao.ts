// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:19 PM Johnny Chu - Chu Hoàng Anh] L4-TON — báo cáo tồn, sổ kho theo mặt hàng, hàng có phát sinh, thẻ kho (open-pos màn Báo cáo tồn kho, Sổ kho, Thẻ kho; tgs-pos/v1 stock-report, stock-ledger, stock-card).
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { ledgerLine, moveLabel, movedSummary, needQty, runningStock, saleQty, stockUnitOf, unitPriceOf, wholeDong, type LedgerLine } from '@open-kiot/retail-kernel';
import { loadItemHeads } from '../ban-hang/nap.js';
import { today } from '../quy/nap.js';
import { dongThe, tenHang, timMotHang, tongTheoKy, tonHienTai } from './nap.js';
import { doc, get, mo, noi } from './chung.js';

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD').refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Ngày không có thật');
const ky = { ...noi, from: DAY.optional(), to: DAY.optional() }, Q = z.string().trim().max(100).default('');
const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const khop = (q: string, ...xs: string[]) => !q || xs.some((x) => khongDau(x).includes(khongDau(q)));
/** Kỳ bỏ trống = hôm nay; gửi ngược thì báo, không tự đảo. */
const kyXem = (i: { from?: string | undefined; to?: string | undefined }) => {
  const to = i.to ?? today(), from = i.from ?? to;
  if (from > to) throw Errors.validation('Từ ngày phải trước hoặc bằng đến ngày', { code: 'RANGE_INVALID' });
  return { from, to };
};

const so = z.object({ n: z.string(), u: z.string(), r: z.string(), ru: z.string(), neg: z.boolean(), text: z.string() });
export const baoCaoTonAction = defineAction({
  id: 'kiot.stock.report', title: 'Báo cáo tồn kho hiện tại', ...doc, expose: get('bao-cao'), input: z.object({ ...noi, q: Q }),
  output: z.object({ khos: z.array(z.string()), rows: z.array(z.object({ kho: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), alias: z.string(), group: z.string(), unit: z.string(), qty: z.string(), in_transit: z.string(), max: z.string().nullable(), need: z.string().nullable(),
    price: z.string(), sale_unit: z.string(), sale_unit_ratio: z.string(), sale_qty: so })) }),
  async handler(ctx, i) {
    const { tx, t, v } = await mo(ctx, i), ton = await tonHienTai(tx, v), ten = await tenHang(tx, t, ton.map((r) => r.item_id));
    const heads = new Map<string, Awaited<ReturnType<typeof loadItemHeads>>>();
    for (const k of v.khos) heads.set(k, await loadItemHeads(tx, t, ton.filter((r) => r.kho === k).map((r) => r.item_id), k));
    const rows = ton.map((r) => {
      const h = ten.get(r.item_id)!, i2 = heads.get(r.kho)!.get(r.item_id), sale = stockUnitOf(i2?.units ?? [{ unit: h.unit, ratio: '1' }]);
      return { kho: r.kho, item_id: r.item_id, sku: h.sku, name: h.name, alias: h.alias, group: h.group, unit: h.unit, qty: r.qty, in_transit: r.di_duong, max: r.max, need: needQty(r.max, r.qty), price: wholeDong(i2 ? unitPriceOf(i2, h.unit) : null),
        sale_unit: sale.unit, sale_unit_ratio: sale.ratio, sale_qty: saleQty(r.qty, sale, h.unit) };
    });
    return { khos: v.khos, rows: sapXep(rows.filter((r) => khop(i.q, r.sku, r.name)), v.khos) };
  },
});

/** Theo mã hàng, rồi theo thứ tự kho của chi nhánh. */
function sapXep<T extends { sku: string; kho: string }>(rows: T[], khos: readonly string[]): T[] {
  return rows.sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : khos.indexOf(a.kho) - khos.indexOf(b.kho)));
}
const COT = ['ton_dau', 'nhap', 'nhap_lai', 'nhap_nb', 'xuat_nb', 'xuat_ban', 'xuat_tra', 'xuat_dc', 'dc_signed', 'khac', 'ton_cuoi'] as const;
const cot = z.object(Object.fromEntries(COT.map((k) => [k, z.string()])) as Record<(typeof COT)[number], z.ZodString>);
async function soKho(ctx: ActionContext, i: { kho?: string | undefined; chi_nhanh?: string | undefined; from?: string | undefined; to?: string | undefined }) {
  const k = kyXem(i), { tx, t, v } = await mo(ctx, i), tong = await tongTheoKy(tx, v, k.from, k.to), ten = await tenHang(tx, t, [...tong.keys()].map((x) => x.split('|')[1]!));
  const rows = [...tong].map(([key, sums]) => { const [kho, id] = key.split('|') as [string, string], h = ten.get(id)!; return { kho, item_id: id, sku: h.sku, name: h.name, unit: h.unit, line: ledgerLine(sums) }; });
  return { ...k, khos: v.khos, rows: sapXep(rows, v.khos) };
}
const phang = (l: LedgerLine) => Object.fromEntries(COT.map((k) => [k, l[k]])) as Record<(typeof COT)[number], string>;

export const soKhoAction = defineAction({
  id: 'kiot.stock.ledger', title: 'Sổ kho theo mặt hàng trong kỳ', ...doc, expose: get('so-kho'), input: z.object({ ...ky, q: Q }),
  output: z.object({ from: z.string(), to: z.string(), khos: z.array(z.string()), rows: z.array(cot.extend({ kho: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string() })) }),
  async handler(ctx, i) {
    const { rows, ...r } = await soKho(ctx, i);
    return { ...r, rows: rows.filter((x) => khop(i.q, x.sku, x.name, x.unit)).map(({ line, ...x }) => ({ ...x, ...phang(line) })) };
  },
});

export const phatSinhAction = defineAction({
  id: 'kiot.stock.moved', title: 'Mặt hàng có phát sinh trong kỳ (kiểm đặc biệt)', ...doc, expose: get('phat-sinh'), input: z.object(ky),
  output: z.object({ from: z.string(), to: z.string(), khos: z.array(z.string()), items: z.array(z.object({ kho: z.string(), item_id: z.string(), sku: z.string(), times: z.number(), summary: z.string(), ton_dau: z.string(), ton_cuoi: z.string() })) }),
  async handler(ctx, i) {
    const { rows, ...r } = await soKho(ctx, i);
    return { ...r, items: rows.filter((x) => x.line.times > 0).map((x) => ({ kho: x.kho, item_id: x.item_id, sku: x.sku, times: x.line.times, summary: movedSummary(x.line), ton_dau: x.line.ton_dau, ton_cuoi: x.line.ton_cuoi })) };
  },
});

export const theKhoAction = defineAction({
  id: 'kiot.stock.card', title: 'Thẻ kho chi tiết của một mặt hàng', ...doc, expose: get('the-kho'), input: z.object({ ...ky, sku: z.string().trim().min(1).max(64) }),
  output: z.object({ from: z.string(), to: z.string(), khos: z.array(z.string()), product: z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string() }), ton_dau: z.string(), ton_cuoi: z.string(),
    by_kho: z.array(z.object({ kho: z.string(), ton_dau: z.string(), ton_cuoi: z.string() })),
    rows: z.array(z.object({ ngay: z.string(), kho: z.string(), phieu: z.string(), doc_ref: z.string(), dien_giai: z.string(), nhap: z.string(), xuat: z.string(), ton_luy_ke: z.string() })) }),
  async handler(ctx, i) {
    const k = kyXem(i), { tx, t, v } = await mo(ctx, i), h = await timMotHang(tx, t, i.sku), tong = await tongTheoKy(tx, v, k.from, k.to, h.id);
    const byKho = v.khos.map((kho) => { const l = ledgerLine(tong.get(`${kho}|${h.id}`) ?? []); return { kho, ton_dau: l.ton_dau, ton_cuoi: l.ton_cuoi }; });
    const dau = ledgerLine([...tong.values()].flat()).ton_dau, the = runningStock(dau, await dongThe(tx, v, h.id, k.from, k.to));
    return { ...k, khos: v.khos, product: { item_id: h.id, sku: h.sku, name: h.name, unit: h.unit }, ton_dau: dau, ton_cuoi: the.closing, by_kho: byKho,
      rows: the.rows.map((r) => ({ ngay: r.ngay, kho: r.kho, phieu: r.phieu, doc_ref: r.doc_ref, dien_giai: moveLabel(r.reason), nhap: r.nhap, xuat: r.xuat, ton_luy_ke: r.ton_luy_ke })) };
  },
});
