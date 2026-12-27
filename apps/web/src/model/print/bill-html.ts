// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — MODEL thuần: HTML + CSS của bill khổ 80 mm, dùng chung cho xem trước và trang in. ADAPT open-pos@104b3075:react/src/core/receipt.ts (RECEIPT_CSS, renderReceiptHtml) và features/receipt/printReceipt.ts.
import type { BillModel, BillRow } from './bill';
import type { BillItem } from './bill-items';

/** Khổ giấy bill (mm); vùng in thật của máy in nhiệt là 72 mm. */
export const PAPER_MM = 80;
const PX_TO_MM = 25.4 / 96;

/** Màu cố định đen trên trắng: đây là giấy in, không theo giao diện sáng / tối. */
export const BILL_CSS = `
.bill { width: 72mm; margin: 0 auto; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: black; line-height: 1.35; }
.bill .b-center { text-align: center; }
.bill .b-store { font-weight: 700; font-size: 13px; text-transform: uppercase; }
.bill .b-logo { display: block; max-width: 48mm; max-height: 18mm; margin: 0 auto 3px; object-fit: contain; }
.bill .b-title { font-weight: 700; font-size: 14px; margin: 6px 0 4px; }
.bill .b-div { border-top: 1px dashed black; margin: 5px 0; }
.bill .b-row { display: flex; justify-content: space-between; gap: 8px; }
.bill .b-row span:last-child { text-align: right; }
.bill .b-strong { font-weight: 700; font-size: 13px; }
.bill table { width: 100%; border-collapse: collapse; font-size: inherit; }
.bill th { font-weight: 700; text-align: right; border-bottom: 1px solid black; padding: 2px 0; }
.bill th:first-child, .bill td:first-child { text-align: left; }
.bill td { text-align: right; vertical-align: top; padding: 2px 0; }
.bill th + th, .bill td + td { padding-left: 4px; white-space: nowrap; }
.bill .b-sub { font-size: 9px; }
.bill tr.b-head td { font-weight: 700; padding-bottom: 0; }
.bill .b-clip { max-width: 70mm; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.bill td.b-in { padding-left: 6px; }
.bill td.b-note { text-align: left; font-style: italic; padding-top: 0; }
.bill .b-foot { text-align: center; font-size: 10px; margin-top: 4px; }
.bill .b-sign { display: flex; justify-content: space-around; padding-bottom: 15mm; }
.bill .b-foot > div { margin-bottom: 4px; }
`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const row = (r: BillRow) => `<div class="b-row${r.strong ? ' b-strong' : ''}"><span>${esc(r.label)}</span><span>${esc(r.value)}</span></div>`;

function itemRow(i: BillItem): string {
  if (i.kind === 'head') return `<tr class="b-head"><td colspan="5"><div class="b-clip">${esc(i.name)}</div></td></tr>`;
  if (i.kind === 'note') return `<tr><td class="b-note b-in" colspan="5">${esc(i.name)}</td></tr>`;
  return `<tr><td${i.inBundle ? ' class="b-in"' : ''}><div>${esc(i.name)}</div><div class="b-sub">${esc(i.sku)} · ${esc(i.unit)}</div></td><td>${esc(i.qty)}</td><td>${esc(i.price)}</td><td>${esc(i.discount)}</td><td>${esc(i.total)}</td></tr>`;
}

export function renderBill(m: BillModel): string {
  const items = m.items.map(itemRow).join('');
  return `<div class="bill"><div class="b-center">${m.shop?.logo ? `<img class="b-logo" src="${esc(m.shop.logo)}" alt="" referrerpolicy="no-referrer">` : ''}<div class="b-store">${esc(m.store)}</div>${(m.shop?.lines ?? []).map((l) => `<div>${esc(l)}</div>`).join('')}<div class="b-title">${esc(m.title)}</div></div>
${m.meta.map(row).join('')}<div class="b-div"></div>
${m.items.length === 0 ? '' : `<table><thead><tr><th>Tên hàng</th><th>SL</th><th>Đơn giá</th><th>CK</th><th>Thành tiền</th></tr></thead><tbody>${items}</tbody></table><div class="b-div"></div>`}
${m.summary.map(row).join('')}<div class="b-div"></div>
${m.payment.map(row).join('')}<div class="b-div"></div>${m.extra?.length ? `${m.extra.map(row).join('')}<div class="b-div"></div>` : ''}
<div class="b-foot">${m.footer.map((g) => `<div>${g.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`).join('')}</div>${m.sign ? `<div class="b-sign">${m.sign.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>`;
}

/** Khổ trang theo chiều cao bill đo được. "80mm auto" không hợp lệ nên trình duyệt sẽ in ra A4; +2 mm để máy in không cắt dòng cuối. */
export const pageCss = (heightPx: number): string => `@page { size: ${PAPER_MM}mm ${Math.max(40, Math.ceil(heightPx * PX_TO_MM) + 2)}mm; margin: 0; }`;

/** Trang in đầy đủ, mỗi phiếu một trang; khổ trang gắn vào thẻ #bill-page sau khi đo. */
export const billDocument = (m: BillModel | BillModel[]): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Bill</title><style>
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: white; width: ${PAPER_MM}mm; max-width: ${PAPER_MM}mm; }
body { padding: 2mm 0 4mm; }
.bill-page { break-after: page; break-inside: avoid; }
.bill-page:last-child { break-after: auto; }
${BILL_CSS}</style><style id="bill-page"></style></head><body>${[m].flat().map((x) => `<div class="bill-page">${renderBill(x)}</div>`).join('')}</body></html>`;
