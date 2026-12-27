// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:42 PM Johnny Chu - Chu Hoàng Anh] P5-KG — MODEL khung giờ bán của chi nhánh: hợp đồng API, kiểm ô nhập.
import { normTime } from '@open-kiot/retail-kernel';
import { newId, type KeyedCall } from '../http';

export interface BranchWindow { branch: string; open: string; close: string; custom: boolean }
export type WindowForm = Pick<BranchWindow, 'open' | 'close'>;
/** Ô sai đầu tiên; null = gửi được. Bỏ trống cả hai ô là về giờ mặc định. */
export const windowProblem = (f: WindowForm): 'open' | 'close' | null =>
  !f.open.trim() && !f.close.trim() ? null : !normTime(f.open) ? 'open' : !normTime(f.close) ? 'close' : null;

export const saleWindowApi = (call: KeyedCall) => ({
  list: async (): Promise<BranchWindow[]> => ((await call('kiot.sale-window.list', {}, { timeoutMs: 10_000 })) as { items: BranchWindow[] }).items,
  save: (branch: string, f: WindowForm): Promise<BranchWindow> => call('kiot.sale-window.set', { branch, open: f.open.trim(), close: f.close.trim() }, { key: newId(), timeoutMs: 20_000 }) as Promise<BranchWindow>,
});
