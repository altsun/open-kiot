// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:32 PM Johnny Chu - Chu Hoàng Anh] P5-TC — CONTROLLER thông tin in trên phiếu, đọc một lần khi vào máy bán và nhận ngay bản mới khi lưu ở Thiết lập. Đọc không được thì phiếu vẫn in với tên cửa hàng đã đăng ký.
import { useSyncExternalStore } from 'react';
import type { KeyedCall } from '../../model/http';
import { shopInfoApi, type ShopInfo } from '../../model/print/shop';

let now: ShopInfo | null = null;
const listeners = new Set<() => void>();
const show = (v: ShopInfo | null) => { now = v; for (const l of listeners) l(); };
// [2026-12-27 09:13 PM Johnny Chu - Chu Hoàng Anh] P5-TC — đăng xuất rồi vào cửa hàng khác khi lượt đọc trước chưa xong: chỉ lượt mới nhất được ghi
let turn = 0;
export const shopInfo = {
  /** Bản vừa lưu là mới nhất: lượt đọc còn dở trước đó không được đè lên. */
  set(v: ShopInfo | null) { turn++; show(v); },
  now: () => now,
  /** Người khác đăng nhập có thể thuộc cửa hàng khác: bỏ bản cũ trước khi đọc. */
  load(call: KeyedCall) { const mine = ++turn; show(null); void shopInfoApi(call).get().then((v) => { if (mine === turn) show(v); }, () => { /* nuot-loi: phiếu vẫn in được, chỉ thiếu địa chỉ và số điện thoại */ }); },
};
export const useShopInfo = (): ShopInfo | null => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => now, () => null);
