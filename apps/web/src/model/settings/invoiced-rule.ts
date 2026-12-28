// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — MODEL công tắc tồn có hoá đơn theo chi nhánh.
import type { KeyedCall } from '../http';

export interface InvoicedRule { chi_nhanh: string; enabled: boolean; connected: boolean; asked_at: string | null; fresh: boolean; items: number; unsure: number; issue: string }
export const invoicedRuleApi = (call: KeyedCall) => ({
  get: async () => ((await call('kiot.invoiced-stock-rule.get', {}, { timeoutMs: 10_000 })) as { branches: InvoicedRule[] }).branches,
  set: async (chi_nhanh: string, enabled: boolean, key: string) => ((await call('kiot.invoiced-stock-rule.set', { chi_nhanh, enabled }, { key, timeoutMs: 20_000 })) as { branches: InvoicedRule[] }).branches,
});
/** Câu nói chi nhánh đang ở đâu; thứ tự là thứ tự người quản lý phải xử lý. */
export const ruleState = (r: InvoicedRule): 'tz_off' | 'tz_unlinked' | 'tz_issue' | 'tz_waiting' | 'tz_fresh' | 'tz_stale' =>
  !r.enabled ? 'tz_off' : !r.connected ? 'tz_unlinked' : r.issue ? 'tz_issue' : !r.asked_at ? 'tz_waiting' : r.fresh ? 'tz_fresh' : 'tz_stale';
