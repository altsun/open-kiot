// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — MODEL nhóm hàng hiện ở màn bán của từng chi nhánh.
import type { ItemGroup } from '@open-kiot/retail-kernel';
import { newId, type KeyedCall } from '../http';

export interface BranchGroups { branch: string; chosen: string[] }
export interface ShownGroups { groups: ItemGroup[]; items: BranchGroups[] }
/** Tên các nhóm đã chọn; nhóm đã ngừng dùng thì hiện mã. */
export const chosenNames = (chosen: readonly string[], groups: readonly ItemGroup[]): string => chosen.map((c) => groups.find((g) => g.code === c)?.name ?? c).join(', ');

export const shownGroupsApi = (call: KeyedCall) => ({
  list: () => call('kiot.sale-groups.list', {}, { timeoutMs: 10_000 }) as Promise<ShownGroups>,
  save: (branch: string, chosen: string[]) => call('kiot.sale-groups.set', { branch, chosen }, { key: newId(), timeoutMs: 20_000 }) as Promise<BranchGroups>,
});
