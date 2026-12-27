// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:17 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — dựng tệp bảng tính (.xls) ngay ở máy bán từ các dòng đang hiện; ô khai kiểu văn bản để chữ người dùng gõ không thành thẻ HTML hay công thức.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cell = (s: string) => `<td style="mso-number-format:'\\@'">${esc(s)}</td>`;

export function sheet(name: string, title: string, head: readonly string[], rows: readonly (readonly string[])[]): { filename: string; content_type: string; content: string } {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const content = `<html><head><meta charset="utf-8"></head><body><h3>${esc(title)}</h3><table border="1"><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table></body></html>`;
  return { filename: `${name}-${stamp}.xls`, content_type: 'application/vnd.ms-excel; charset=utf-8', content };
}
