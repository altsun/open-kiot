// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:26 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — hợp đồng form đề nghị điều chuyển: kiot.transfer-request.options / items / get / create / update, kiot.stock-lot.list.
import type { KeyedCall } from '../http';
import { at } from './api';
import type { StockRequest } from './transfer-api';

export interface Receive { chi_nhanh: string | null; kho: string; is_parent: boolean }
export interface RequestOptions { chi_nhanh: string; kho: string; staff_name: string; receive: Receive[]; reasons: { code: string; label: string }[] }
export interface RequestItem { item_id: string; sku: string; name: string; unit: string; qty: string; barcodes: string[]; price: string; units: { unit: string; ratio: string; price?: string }[] }
export interface Lot { lot_no: string; exp_date: string | null; qty: string }
export interface RequestBody { chi_nhanh?: string; to_chi_nhanh?: string; to_kho?: string; partner_code: string; partner_name: string; reason_code: string; note: string;
  lines: { line_key: string; item_id: string; qty: string; note: string; lot_no?: string; exp_date?: string | null }[] }

const READ = { timeoutMs: 20_000 };
/** Cắt danh sách mã thành từng lượt hỏi vừa độ dài địa chỉ. */
export function chunks(codes: readonly string[], max = 1800): string[] {
  const out: string[] = [];
  for (const c of new Set(codes.map((x) => x.trim()).filter((x) => x && !x.includes(',')))) { const last = out.at(-1); if (last !== undefined && last.length + c.length < max) out[out.length - 1] = `${last},${c}`; else out.push(c); }
  return out;
}
export function requestApi(call: KeyedCall) {
  return {
    options: (b: string | null): Promise<RequestOptions> => call('kiot.transfer-request.options', at(b), READ),
    items: (b: string | null, q: string): Promise<RequestItem[]> => call('kiot.transfer-request.items', { ...at(b), q }, READ).then((r: { items: RequestItem[] }) => r.items),
    /** Khớp đúng mã hàng hoặc mã vạch, cho tệp Excel và lúc mở phiếu để sửa. */
    async byCodes(b: string | null, codes: readonly string[]): Promise<RequestItem[]> {
      const m = new Map<string, RequestItem>();
      for (const c of chunks(codes)) for (const x of ((await call('kiot.transfer-request.items', { ...at(b), codes: c }, READ)) as { items: RequestItem[] }).items) m.set(x.item_id, x);
      return [...m.values()];
    },
    /** Lô còn tồn ở kho gửi theo mặt hàng, hạn gần trước. */
    async lots(b: string | null, kho: string, skus: readonly string[]): Promise<Map<string, Lot[]>> {
      const m = new Map<string, Lot[]>();
      for (const sku of chunks(skus)) for (const r of ((await call('kiot.stock-lot.list', { ...at(b), kho, sku }, READ)) as { rows: { item_id: string; lots: Lot[] }[] }).rows) m.set(r.item_id, r.lots);
      return m;
    },
    get: (request_ref: string): Promise<StockRequest> => call('kiot.transfer-request.get', { request_ref }, READ),
    create: (body: RequestBody, key: string): Promise<StockRequest> => call('kiot.transfer-request.create', { ...body }, { key, ...READ }),
    update: (request_ref: string, version: number, { chi_nhanh: _c, ...body }: RequestBody, key: string): Promise<StockRequest> => call('kiot.transfer-request.update', { ...body, request_ref, version }, { key, ...READ }),
  };
}
export type RequestApi = ReturnType<typeof requestApi>;
