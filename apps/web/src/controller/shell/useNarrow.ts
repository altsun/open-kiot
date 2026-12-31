// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:24 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — CONTROLLER màn hẹp: năm nhóm menu không đủ chỗ trên một hàng thì gộp thành một nút.
import { useSyncExternalStore } from 'react';

/** Trùng với điểm gãy của .ks-top trong giao-dien.css. */
const query = () => matchMedia('(max-width: 1100px)');
const subscribe = (on: () => void) => { const q = query(); q.addEventListener('change', on); return () => q.removeEventListener('change', on); };
export const useNarrow = (): boolean => useSyncExternalStore(subscribe, () => query().matches, () => false);
