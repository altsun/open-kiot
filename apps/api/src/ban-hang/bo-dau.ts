// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:37 PM Johnny Chu - Chu Hoàng Anh] L4-DANH-MUC — bỏ dấu tiếng Việt để tìm khách, tìm hàng; tách từ khach.ts (open-ketoan modules/pos customers.ts:19, 80-82).
import { sql, type RawBuilder } from 'kysely';

/** Bỏ dấu tiếng Việt, chữ thường. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Bảng cho translate(): CSDL không cần extension unaccent
const VN_FROM = 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ';
const VN_TO = [...VN_FROM].map(fold).join('');
/** Cột chữ đã bỏ dấu, chữ thường, để so với fold(). */
export const folded = (col: RawBuilder<unknown>): RawBuilder<string> => sql`translate(lower(normalize(${col}, NFC)), ${VN_FROM}, ${VN_TO})`;
