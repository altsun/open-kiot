// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — MODEL thuần: ghi chú tổng, nguồn bán của một hoá đơn; số trình bày Tiền hàng / Chiết khấu cộng từ các dòng máy chủ báo giá. PORT open-pos@104b3075:react/src/features/cart/cartLogic.ts (setNote, setSaleSource).
import type { QuotedLine } from './api';
import { isLocked, type CartState, type CartTab, type Env } from './cart';
import { sum } from './money';

export const NOTE_MAX = 1000;
export interface SaleSource { code: string; name: string; active: boolean }

const edit = (s: CartState, id: string, env: Env, x: Partial<CartTab>): CartState =>
  ({ ...s, tabs: s.tabs.map((t) => (t.id === id && !isLocked(t) ? { ...t, ...x, touchedAt: env.now } : t)) });
export const setNote = (s: CartState, id: string, text: string, env: Env): CartState => edit(s, id, env, { note: text.slice(0, NOTE_MAX) });
export const setSource = (s: CartState, id: string, code: string, env: Env): CartState => edit(s, id, env, { source: code });

/** Nguồn đang hiện của hoá đơn: đã chọn và còn dùng, không thì dòng đầu danh sách. Không có danh sách ⇒ để máy chủ tự ghi nguồn mặc định. */
export const sourceOf = (list: readonly SaleSource[], picked: string | undefined): string | undefined => (list.find((x) => x.code === picked) ?? list[0])?.code;

/** Tiền hàng = giá gồm thuế trước giảm; Chiết khấu = khuyến mại + giảm tay. Tổng là số của máy chủ. */
export const goodsAndDiscount = (lines: readonly Pick<QuotedLine, 'gross' | 'discount_gross'>[]): { goods: string; discount: string } =>
  ({ goods: sum(lines.flatMap((l) => [l.gross, l.discount_gross])), discount: sum(lines.map((l) => l.discount_gross)) });
