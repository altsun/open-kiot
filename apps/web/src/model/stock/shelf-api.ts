// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — hợp đồng kệ kiểm kho: kiot.shelf-layout.get / save / sources / from.
import type { KeyedCall } from '../http';
import { at } from './api';
import type { Shelf } from './shelf';

export interface Layout { chi_nhanh: string; shelves: Shelf[]; updated_at: string | null }
export interface Source { chi_nhanh: string; count: number; shelves: number; updated_at: string }
const READ = { timeoutMs: 20_000 };
export const shelfApi = (call: KeyedCall) => ({
  get: (b: string | null): Promise<Layout> => call('kiot.shelf-layout.get', at(b), READ),
  sources: (b: string | null): Promise<Source[]> => call('kiot.shelf-layout.sources', at(b), READ).then((r: { sources: Source[] }) => r.sources),
  from: (tu_chi_nhanh: string): Promise<Layout> => call('kiot.shelf-layout.from', { tu_chi_nhanh }, READ),
  save: (b: string | null, shelves: readonly Shelf[], key: string): Promise<Layout> => call('kiot.shelf-layout.save', { ...at(b), shelves: shelves.map(({ name, skus }) => ({ name, skus })) }, { key, ...READ }),
});
export type ShelfApi = ReturnType<typeof shelfApi>;
