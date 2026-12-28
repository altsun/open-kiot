// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — hợp đồng đọc tồn kho: kiot.stock.report / ledger / moved / card / document / find.
import type { KeyedCall } from '../http';

export interface SaleQtyParts { n: string; u: string; r: string; ru: string; neg: boolean; text: string }
export interface StockRow { kho: string; item_id: string; sku: string; name: string; alias: string; group: string; unit: string; qty: string; in_transit: string; max: string | null; need: string | null; price: string; sale_qty: SaleQtyParts }
export interface Report { khos: string[]; rows: StockRow[] }
export interface Moved { from: string; to: string; items: { kho: string; item_id: string; summary: string }[] }
export type LedgerKey = 'ton_dau' | 'nhap' | 'nhap_lai' | 'nhap_nb' | 'xuat_nb' | 'xuat_ban' | 'xuat_tra' | 'xuat_dc' | 'dc_signed' | 'khac' | 'ton_cuoi';
export type LedgerRow = Record<LedgerKey, string> & { kho: string; item_id: string; sku: string; name: string; unit: string };
export interface Ledger { from: string; to: string; khos: string[]; rows: LedgerRow[] }
export interface CardRow { ngay: string; kho: string; phieu: string; doc_ref: string; dien_giai: string; nhap: string; xuat: string; ton_luy_ke: string }
export interface Card { from: string; to: string; khos: string[]; product: { item_id: string; sku: string; name: string; unit: string }; ton_dau: string; ton_cuoi: string; by_kho: { kho: string; ton_dau: string; ton_cuoi: string }[]; rows: CardRow[] }
export interface Doc { code: string; type_label: string; ngay: string; note: string; khach: { ma: string; ten: string; dt: string }; items: { sku: string; name: string; unit: string; qty: string }[] }
export interface Found { item_id: string; sku: string; name: string; unit: string; qty: string }
/** Trống = hôm nay theo giờ máy chủ. */
export interface Period { from?: string; to?: string }

const READ = { timeoutMs: 20_000 };
/** `chi_nhanh` chỉ gửi khi đã chọn: cửa hàng một chi nhánh thì máy chủ tự biết. */
export const at = (branch: string | null) => (branch === null ? {} : { chi_nhanh: branch });
const period = (p: Period) => ({ ...(p.from ? { from: p.from } : {}), ...(p.to ? { to: p.to } : {}) });

export const stockApi = (call: KeyedCall) => ({
  /** Tồn của đúng một kho (kho của quầy). */
  at: (kho: string, branch: string): Promise<Report> => call('kiot.stock.report', { kho, chi_nhanh: branch }, READ),
  report: (b: string | null): Promise<Report> => call('kiot.stock.report', at(b), READ),
  ledger: (b: string | null, p: Period): Promise<Ledger> => call('kiot.stock.ledger', { ...at(b), ...period(p) }, READ),
  moved: (b: string | null, p: Period): Promise<Moved> => call('kiot.stock.moved', { ...at(b), ...period(p) }, READ),
  card: (b: string | null, sku: string, p: Period): Promise<Card> => call('kiot.stock.card', { ...at(b), ...period(p), sku }, READ),
  document: (b: string | null, ref: string): Promise<Doc> => call('kiot.stock.document', { ...at(b), ref }, READ),
  find: (b: string | null, q: string): Promise<Found[]> => call('kiot.stock.find', { ...at(b), q }, READ).then((r: { rows: Found[] }) => r.rows),
});
export type StockApi = ReturnType<typeof stockApi>;
