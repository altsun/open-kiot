// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — MODEL danh sách nguồn bán của cửa hàng: hợp đồng API và phiếu khai. Luật ở máy chủ (retail.sale-source): mã không đổi, không xoá, đơn cũ giữ tên lúc bán.
import { newId, type KeyedCall } from '../http';

export type SourceKind = 'online' | 'offline';
export interface ShopSource { code: string; name: string; kind: SourceKind; sort_order: number; active: boolean; used: boolean }
export interface SourceForm { code: string; name: string; kind: SourceKind; order: string }
export interface SourceBody { code: string; name: string; kind: SourceKind; sort_order?: number; active?: boolean }

type List = { items: ShopSource[] };
export const shopSourcesApi = (call: KeyedCall) => ({
  list: async (): Promise<ShopSource[]> => ((await call('kiot.sale-source.list', {}, { timeoutMs: 15_000 })) as List).items,
  save: async (body: SourceBody, isNew: boolean, key = newId()): Promise<ShopSource[]> => ((await call(isNew ? 'kiot.sale-source.create' : 'kiot.sale-source.update', { ...body }, { key, timeoutMs: 20_000 })) as List).items,
});

export const sourceForm = (s: ShopSource | null): SourceForm => (s ? { code: s.code, name: s.name, kind: s.kind, order: String(s.sort_order) } : { code: '', name: '', kind: 'offline', order: '' });

/** Ô đầu tiên phải sửa, hoặc nội dung để gửi. Thứ tự để trống: máy chủ xếp cuối (thêm mới) hoặc giữ chỗ cũ (sửa). */
export function sourceBody(x: SourceForm): { bad: 'code' | 'name' | 'order' } | { body: SourceBody } {
  const code = x.code.trim().toUpperCase(), name = x.name.trim(), order = x.order.trim();
  if (!/^[A-Z0-9_]{1,32}$/.test(code)) return { bad: 'code' };
  if (!name) return { bad: 'name' };
  if (order !== '' && (!/^\d{1,6}$/.test(order) || Number(order) > 100_000)) return { bad: 'order' };
  return { body: { code, name, kind: x.kind, ...(order === '' ? {} : { sort_order: Number(order) }) } };
}
/** Ngừng dùng hoặc dùng lại: chỉ đổi trạng thái, các ô khác gửi đúng như đang có. */
export const turned = (s: ShopSource): SourceBody => ({ code: s.code, name: s.name, kind: s.kind, sort_order: s.sort_order, active: !s.active });
