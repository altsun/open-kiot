// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — MODEL thuần: bảng Excel (HTML đuôi .xls như xuat-excel.ts của sổ quỹ). Ô chữ giữ nguyên số 0 đầu và không thành công thức; ô số mang giá trị gốc nên cộng được trên mọi ngôn ngữ máy.
export type Cell = string | { n: string };
/** Ô số; không có số thì để trống. */
export const num = (n: string | null): Cell => (n === null ? '' : { n });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cell = (c: Cell) => (typeof c === 'string' ? `<td style="mso-number-format:'\\@'">${esc(c)}</td>` : `<td x:num="${esc(c.n)}" sdval="${esc(c.n)}">${esc(c.n)}</td>`);

export function sheetHtml(rows: readonly (readonly Cell[])[]): string {
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table></body></html>`;
}
export const sheetFile = (name: string, rows: readonly (readonly Cell[])[]) => ({ filename: `${name}.xls`, content_type: 'application/vnd.ms-excel; charset=utf-8', content: sheetHtml(rows) });

/** Dấu giờ của tên tệp, giờ máy: YYYYMMDDHHmm. */
export const fileStamp = (d = new Date()): string => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map((x) => String(x).padStart(2, '0')).join('');
