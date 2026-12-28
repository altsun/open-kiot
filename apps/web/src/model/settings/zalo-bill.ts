// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:22 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — MODEL nhóm Zalo nhận báo đơn của từng chi nhánh: hợp đồng API.
import { newId, type KeyedCall } from '../http';

export interface ZaloBranch { branch: string; group: string; last: { sale_no: string; state: 'queued' | 'sending' | 'sent' | 'failed' | 'unknown'; message: string; at: string } | null }
export interface ZaloBill { link: 'none' | 'simulated' | 'live'; items: ZaloBranch[] }
export const groupBad = (v: string): boolean => v.trim() !== '' && !/^[A-Za-z0-9_.:-]{1,100}$/.test(v.trim());
export const zaloBillApi = (call: KeyedCall) => ({
  list: (): Promise<ZaloBill> => call('kiot.zalo-bill.list', {}, { timeoutMs: 15_000 }) as Promise<ZaloBill>,
  set: (branch: string, group: string): Promise<ZaloBranch> => call('kiot.zalo-bill.set', { branch, group: group.trim() }, { key: newId(), timeoutMs: 20_000 }) as Promise<ZaloBranch>,
});
