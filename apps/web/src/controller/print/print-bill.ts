// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — in bill qua khung ẩn khổ 80 mm: đo chiều cao thật rồi mới đặt khổ giấy theo phiếu cao nhất, dọn khung sau khi in hoặc sau 60 giây. ADAPT open-pos@104b3075:react/src/features/receipt/printReceipt.ts.
import { tracker } from '../../model/activity/tracker';
import type { BillModel } from '../../model/print/bill';
import { PAPER_MM, billDocument, pageCss } from '../../model/print/bill-html';

/** Lề trên 2 mm + dưới 4 mm của trang in, tính bằng px. */
const PADDING_PX = 23;
export const CLEANUP_MS = 60_000;

export function printBill(model: BillModel | BillModel[]): void {
  const back = document.activeElement;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.dataset.bill = '';
  // Khung phải rộng đúng khổ giấy: khung rộng 0 thì chữ gãy từng ký tự và chiều cao đo sai.
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: `${PAPER_MM}mm`, height: '0', border: '0', visibility: 'hidden' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(billDocument(model));
  doc.close();
  doc.getElementById('bill-page')!.textContent = pageCss(Math.max(...Array.from(doc.querySelectorAll<HTMLElement>('.bill-page'), (p) => p.scrollHeight)) + PADDING_PX);
  const win = frame.contentWindow!;
  // Khung in giữ con trỏ; trả về chỗ cũ để Enter bán đơn mới ngay sau khi in
  const cleanup = () => { if (!frame.isConnected) return; frame.remove(); if (back instanceof HTMLElement && back.isConnected) back.focus(); };
  win.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(cleanup, CLEANUP_MS); // trình duyệt không báo khi người dùng huỷ hộp in
  win.focus();
  win.print();
  tracker.push('order_print'); // P5-NK
}
