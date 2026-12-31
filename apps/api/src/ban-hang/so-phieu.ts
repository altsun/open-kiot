// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-30 05:58 PM Johnny Chu - Chu Hoàng Anh] P-OFF-SUA — MM-5: phiếu khách cầm có thể in số khác số đơn (mã tạm lúc mất mạng, số trong dải mà đơn đã ghi bằng đường có mạng). Tra bằng số nào cũng ra đơn.
import { sql } from 'kysely';

type Sale = 's' | 'kiot_sale';
/** Số trên phiếu khách cầm; không lưu riêng thì là số đơn. */
export const printedNoOf = (s: Sale) => sql<string>`coalesce(${sql.ref(`${s}.printed_no`)}, ${sql.ref(`${s}.sale_no`)})`;
/** Lọc danh sách theo số: `p` là mẫu ILIKE đã thoát ký tự đặc biệt. */
export const noLike = (s: Sale, p: string | null) => sql<boolean>`(${sql.ref(`${s}.sale_no`)} ILIKE ${p} OR coalesce(${sql.ref(`${s}.printed_no`)}, '') ILIKE ${p})`;
