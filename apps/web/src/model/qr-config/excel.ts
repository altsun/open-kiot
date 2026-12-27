// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — tệp Excel nhiều trang có tô màu (SpreadsheetML), dựng ở máy đang mở; mọi ô là chữ nên nội dung cửa hàng gõ không thành công thức, số tài khoản dài không bị đổi dạng. Theo assets/js/tgs-pos-qr-overview.js:buildSheet.
import { statusOf, type QrShop, type StatusKey } from './api';

export interface Book { name: string; title: string; note: string; accent: string; head: readonly string[]; widths: readonly number[]; rows: readonly { cells: readonly string[]; tone: string }[]; toneCol: number }
const xml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\r?\n/g, '&#10;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const style = (id: string, fill: string, color: string, bold = false) => `<Style ss:ID="${id}"><Alignment ss:Vertical="Top" ss:WrapText="1"/><Font ss:Color="#${color}"${bold ? ' ss:Bold="1"' : ''}/><Interior ss:Color="#${fill}" ss:Pattern="Solid"/></Style>`;
/** Màu theo nhóm cần xử lý, giữ đúng bảng màu của tệp POS. */
export const TONES: Record<StatusKey, readonly [string, string]> = { none: ['FFC7CE', '9C0006'], no_qr: ['FCE4D6', 'C2410C'], no_bill: ['FCE4D6', 'C2410C'], approved: ['C6EFCE', '006100'], rejected: ['FCE4D6', 'C2410C'], pending: ['FFEB9C', '9C6500'] };

export function workbook(sheets: readonly Book[]): string {
  const cell = (s: string, id = 'n', extra = '') => `<Cell ss:StyleID="${id}"${extra}><Data ss:Type="String">${xml(s)}</Data></Cell>`;
  const one = (b: Book, i: number) => { const span = ` ss:MergeAcross="${b.head.length - 1}"`, last = 3 + b.rows.length;
    return `<Worksheet ss:Name="${xml(b.name)}"><Names><NamedRange ss:Name="_FilterDatabase" ss:RefersTo="='${xml(b.name)}'!R3C1:R${last}C${b.head.length}" ss:Hidden="1"/></Names><Table>${b.widths.map((w) => `<Column ss:Width="${w * 6}"/>`).join('')}
<Row ss:Height="26">${cell(b.title, `t${i}`, span)}</Row><Row>${cell(b.note, 'note', span)}</Row><Row>${b.head.map((h) => cell(h, 'head')).join('')}</Row>
${b.rows.map((r) => `<Row>${r.cells.map((c, k) => cell(c, k === b.toneCol ? r.tone : 'n')).join('')}</Row>`).join('\n')}</Table><AutoFilter x:Range="R3C1:R${last}C${b.head.length}" xmlns="urn:schemas-microsoft-com:office:excel"/></Worksheet>`; };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:x="urn:schemas-microsoft-com:office:excel"><Styles>${style('n', 'FFFFFF', '333333')}${style('note', 'F2F7FC', '7A7A7A')}${style('head', '1F3864', 'FFFFFF', true)}${sheets.map((b, i) => style(`t${i}`, b.accent, 'FFFFFF', true)).join('')}${Object.entries(TONES).map(([k, [fill, color]]) => style(k, fill, color, true)).join('')}</Styles>${sheets.map(one).join('')}</Workbook>`;
}

const HEAD = ['STT', 'Mã cửa hàng', 'Quầy', 'Trạng thái', 'Tên cửa hàng trên phiếu', 'Địa chỉ trên phiếu', 'SĐT trên phiếu', 'Ngân hàng', 'BIN', 'Số tài khoản', 'Chủ tài khoản', 'Người gửi', 'Chức vụ', 'SĐT người gửi', 'Thời gian gửi', 'Số lần gửi', 'Ghi chú của cửa hàng', 'Ghi chú quản trị', 'Người duyệt'] as const;
const WIDTHS = [6, 14, 24, 18, 30, 38, 15, 20, 9, 20, 24, 20, 18, 15, 17, 10, 32, 30, 18];
export const STATUS_VI: Record<StatusKey, string> = { none: 'CHƯA GỬI', no_qr: 'THIẾU ẢNH QR', no_bill: 'THIẾU ẢNH PHIẾU', approved: 'ĐÃ ĐỒNG Ý', rejected: 'YÊU CẦU GỬI LẠI', pending: 'CHỜ DUYỆT' };

/** Ba trang như POS: tất cả; đã gửi đủ (để đấu nối); còn thiếu (để nhắc). Trang không có dòng nào thì bỏ. */
export function qrWorkbook(shops: readonly QrShop[], when: (iso: string) => string, now: string): string {
  const full = shops.filter((s) => s.config?.has_qr && s.config.has_bill), lacking = shops.filter((s) => !full.includes(s));
  const page = (name: string, title: string, accent: string, list: readonly QrShop[]): Book => ({
    name, title, accent, head: HEAD, widths: WIDTHS, toneCol: 3, note: `Kết xuất lúc ${now} | Tổng: ${list.length} cửa hàng`,
    rows: list.map((s, i) => { const c = s.config, k = statusOf(c);
      return { tone: k, cells: [String(i + 1), s.branch, s.counters.join(', '), STATUS_VI[k], ...(c ? [c.bill_shop_name, c.bill_address, c.bill_phone, c.bank_name, c.bank_bin, c.account_number, c.account_holder, c.submitter_name, c.submitter_role, c.contact_phone, when(c.submitted_at), String(c.submit_count), c.shop_note, c.admin_note, c.reviewed_by_name] : Array<string>(15).fill(''))] }; }),
  });
  return workbook([page('TỔNG HỢP', 'TỔNG HỢP QR VÀ PHIẾU BÁN HÀNG CỦA CÁC CỬA HÀNG', '1F3864', shops),
    ...(full.length ? [page('ĐÃ GỬI ĐỦ', 'CỬA HÀNG ĐÃ GỬI ĐỦ - DỮ LIỆU ĐẤU NỐI VIETQR', '2E75B6', full)] : []), ...(lacking.length ? [page('CÒN THIẾU', 'CỬA HÀNG CÒN THIẾU ẢNH - CẦN LIÊN HỆ NHẮC', 'C00000', lacking)] : [])]);
}
