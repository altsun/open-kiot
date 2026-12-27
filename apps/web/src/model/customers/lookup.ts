// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:27 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — MODEL màn Tra cứu lịch sử toàn quốc: luật gõ và câu báo (PORT open-pos@104b3075:react/src/features/customers/lookup.ts); số theo chi nhánh do máy chủ cộng (kiot.customer.lookup).
import type { KeyedCall } from '../http';
import { normalizePhone } from '@open-kiot/retail-kernel';
import { fullPhone } from '../sale/customer';
import { fold } from '../stock/rows';
import type { Customer } from './api';

export interface BranchSum { chi_nhanh: string; orders: number; total: string; last_order_at: string }
export interface LookupOrder { sale_id: string; sale_no: string; chi_nhanh: string; created_at: string; sale_status: string; items: string; total: string; bill_z: boolean }
export interface Lookup { customer: Customer; branches: BranchSum[]; orders: number; sum_total: string; last_order_at: string | null; total: number; page: number; pages: number; items: LookupOrder[] }

/** Câu báo: khoá chữ và phần điền vào câu. */
export interface Said { key: string; q?: string }
export type LookupQuery = { kind: 'phone' | 'name'; q: string } | { kind: 'invalid'; said: Said };

/** Số: gõ vài số cuối cũng được, ít nhất 3 số. Tên: không dấu cũng ra, ít nhất 3 chữ. */
export function parseLookup(raw: string): LookupQuery {
  const s = raw.trim();
  if (!s) return { kind: 'invalid', said: { key: 'tc_empty' } };
  if (/^[\d\s.+-]+$/.test(s)) {
    const q = normalizePhone(s);
    return q.length >= 3 ? { kind: 'phone', q } : { kind: 'invalid', said: { key: 'tc_short_phone' } };
  }
  return fold(s).replace(/\s+/g, '').length >= 3 ? { kind: 'name', q: s } : { kind: 'invalid', said: { key: 'tc_short_name' } };
}
export const notFound = (x: Extract<LookupQuery, { q: string }>): Said => ({ key: x.kind === 'name' ? 'tc_no_name' : fullPhone(x.q) ? 'tc_no_phone' : 'tc_no_part', q: x.q });

/** `branch`: undefined = mọi chi nhánh; chuỗi rỗng = chi nhánh chưa đặt mã. */
export const lookupCall = (call: KeyedCall, code: string, branch: string | undefined, page: number): Promise<Lookup> =>
  call('kiot.customer.lookup', { code, page, ...(branch === undefined ? {} : branch ? { chi_nhanh: branch } : { chua_ma: '1' }) }, { timeoutMs: 15_000 });
