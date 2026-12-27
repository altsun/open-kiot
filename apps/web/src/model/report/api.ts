// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — hợp đồng đọc báo cáo bán hàng: kiot.report.sales-lines / sales-docs / collections / by-category / daily. Mọi báo cáo về cùng một dạng để dùng chung một bảng.
import type { ItemGroup } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../http';
import { at } from '../stock/api';
import type { Overview } from './overview';
import type { Running } from './policy';
import type { ReportRange } from './range';
import type { ReportQuery } from './route';

interface Who { created_by: string; created_by_name: string; partner_code: string; partner_name: string; partner_phone: string; methods: string[]; source_name: string; note: string; sale_branch: string }
export interface LineRow extends Who { key: string; is_return: boolean; sale_id: string; doc: string; created_at: string; sku: string; name: string; group: string; unit: string; qty: string; price: string; discount: string; gross: string; revenue: string; lots: { lot_no: string; exp_date: string | null; qty: string }[] }
export interface DocRow extends Who { key: string; is_return: boolean; sale_id: string; doc: string; created_at: string; total: string; paid: string; debt: string; manual_gift: boolean }
export interface CollectRow { key: string; kind: 'sale' | 'debt'; receipt_no: string; received_at: string; sale_id: string; sale_no: string; sale_at: string | null; amount: string; method: string; bank: string; partner_code: string; partner_name: string; sale_branch: string; note: string; created_by_name: string }
export interface GroupRow { sku: string; name: string; group: string; qty: string; revenue: string }
export interface DayRow { date: string; qty: string; revenue: string; share: string }
export interface CareRow { key: string; sale_id: string; doc: string; created_at: string; sku: string; name: string; qty: string; base_unit: string; partner_name: string; partner_phone: string; address: string; birthday: string | null; note: string }
export interface MethodSum { method: string; amount: string }
export interface Got<R> { branch: string; items: R[]; total: number; page: number; /** 0 = không chia trang. */ size: number; sums: Readonly<Record<string, string>>; groups?: ItemGroup[]; methods?: MethodSum[]; /** Số khách khác nhau của cả khoảng. */ customers?: number }

const READ = { timeoutMs: 30_000 };
interface Raw<R> { chi_nhanh: string; items: R[]; sums: Record<string, string> }
type Paged<R> = Raw<R> & { total: number; page: number; page_size: number };
const paged = <R>({ chi_nhanh, page_size, ...r }: Paged<R>): Got<R> => ({ ...r, branch: chi_nhanh, size: page_size });
const whole = <R>({ chi_nhanh, items, sums, groups }: Raw<R> & { groups: ItemGroup[] }): Got<R> => ({ branch: chi_nhanh, items, sums, groups, total: items.length, page: 1, size: 0 });

export const reportApi = (call: KeyedCall) => {
  const ask = <T>(id: string, b: string | null, x: ReportQuery, more: object): Promise<T> => call(id, { ...at(b), from: x.from, to: x.to, ...more }, READ);
  const groups = (x: ReportQuery) => (x.groups.length ? { groups: x.groups.join(',') } : {});
  return {
    dong: (b: string | null, x: ReportQuery) => ask<Paged<LineRow>>('kiot.report.sales-lines', b, x, { kind: x.kind, q: x.q, page: x.page }).then(paged),
    phieu: (b: string | null, x: ReportQuery) => ask<Paged<DocRow>>('kiot.report.sales-docs', b, x, { kind: x.kind, q: x.q, page: x.page }).then(paged),
    thu: (b: string | null, x: ReportQuery) => ask<Omit<Paged<CollectRow>, 'sums'> & { sum: string; by_method: MethodSum[] }>('kiot.report.collections', b, x, { method: x.method, page: x.page })
      .then(({ sum, by_method, ...r }): Got<CollectRow> => ({ ...paged({ ...r, sums: { amount: sum } }), methods: by_method })),
    nhom: (b: string | null, x: ReportQuery) => ask<Raw<GroupRow> & { groups: ItemGroup[] }>('kiot.report.by-category', b, x, groups(x)).then(whole),
    ngay: (b: string | null, x: ReportQuery) => ask<Raw<DayRow> & { groups: ItemGroup[] }>('kiot.report.daily', b, x, groups(x)).then(whole),
    cskh: (b: string | null, x: ReportQuery) => ask<Paged<CareRow> & { customers: number }>('kiot.report.care-log', b, x, { page: x.page }).then(paged),
    overview: (b: string | null, x: ReportRange): Promise<Overview> => call('kiot.report.overview', { ...at(b), from: x.from, to: x.to }, READ),
    policies: (b: string | null): Promise<Running> => call('kiot.promo.running', at(b), READ),
  };
};
export type ReportApi = ReturnType<typeof reportApi>;
