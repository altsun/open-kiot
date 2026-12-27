// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:32 PM Johnny Chu - Chu Hoàng Anh] P5-TC — CONTROLLER thông tin in trên phiếu, đọc một lần khi vào máy bán và nhận ngay bản mới khi lưu ở Thiết lập. Đọc không được thì phiếu vẫn in với tên cửa hàng đã đăng ký.
import { useSyncExternalStore } from 'react';
import type { KeyedCall } from '../../model/http';
import { shopInfoApi, type ShopInfo } from '../../model/print/shop';

let now: ShopInfo | null = null;
const listeners = new Set<() => void>();
const set = (v: ShopInfo | null) => { now = v; for (const l of listeners) l(); };
export const shopInfo = {
  set,
  /** Người khác đăng nhập có thể thuộc cửa hàng khác: bỏ bản cũ trước khi đọc. */
  load(call: KeyedCall) { set(null); void shopInfoApi(call).get().then(set, () => { /* nuot-loi: phiếu vẫn in được, chỉ thiếu địa chỉ và số điện thoại */ }); },
};
export const useShopInfo = (): ShopInfo | null => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => now, () => null);
