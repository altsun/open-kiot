// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:18 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — nội dung tin báo đơn: bill chính, bill Z kèm lý do từng dòng, hàng dưới 24 tháng, trạng thái hoá đơn. Mọi số đọc lại từ sổ lúc gửi, không lấy từ trình duyệt.
//   ADAPT open-pos functions/ajax/class-tgs-pos-ajax-sale-bill-zalo.php (tax_status, promo_line_reasons, under24_lines): cách bày tin là của Kiot vì phần dựng tin nằm ở plugin khác.
import { sql } from 'kysely';
import type { readSale } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { ageView } from '../hoa-don/duoi-24.js';
import type { EinvoiceRow } from '../hoa-don/xem-truoc.js';

type Sale = Awaited<ReturnType<typeof readSale>>;
export type TaxState = 'no_tax' | 'sent';
/** 1234567.5 → 1.234.567,5; chỉ thao tác trên chuỗi. */
export const vnd = (v: string): string => { const [a = '0', b] = v.split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (b && /[1-9]/.test(b) ? `,${b.replace(/0+$/, '')}` : ''); };

export function taxLine(state: TaxState, row: Pick<EinvoiceRow, 'state' | 'invoice_no' | 'message'>): string {
  if (state === 'no_tax') return 'Hoá đơn: không có dòng phải khai';
  if (row.state === 'done') return `Hoá đơn: ${row.invoice_no} đã gửi cơ quan thuế`;
  if (row.invoice_no && row.state === 'issued') return `Hoá đơn: ${row.invoice_no} đang chờ cơ quan thuế`;
  if (row.state === 'queued') return 'Hoá đơn: đang phát hành lại';
  return `Hoá đơn: CHƯA ĐƯỢC${row.invoice_no ? ` (số ${row.invoice_no})` : ''} — ${row.message || 'nhà cung cấp chưa cấp số'}`;
}

/** Bill Z luôn đi kèm bill chính trong cùng một tin. */
export async function billText(tx: Tx, tenantId: string, s: Sale, state: TaxState, row: Pick<EinvoiceRow, 'state' | 'invoice_no' | 'message'>): Promise<string> {
  const age = await ageView(tx, tenantId, s.sale_id, s.lines);
  const free = new Set((await sql<{ item_id: string }>`SELECT item_id::text FROM kiot_hang_ban WHERE tenant_id = ${tenantId}::bigint AND item_id = ANY(${s.lines.map((l) => l.item_id)}::text[]) AND NOT (gui_thue AND khai_thue AND NOT noi_bo)`.execute(tx)).rows.map((r) => r.item_id));
  const line = (l: Sale['lines'][number], tag = '') => `- ${l.name} x${l.qty} ${l.unit}: ${vnd(l.gross)}${tag}`;
  // mã khai không gửi thuế ⇒ z; quà của hàng dưới 24 tháng ⇒ under24; còn lại là dòng 0đ thu ngân tự chuyển
  const why = (l: Sale['lines'][number]) => { const g = age.giftOf(l); return free.has(l.item_id) ? 'hàng không khai thuế' : g && (g.scope === 'order' ? age.main.size > 0 : g.parentUnder24) ? 'quà của hàng dưới 24 tháng' : 'chuyển tay'; };
  const main = s.lines.filter((l) => !l.bill_z), z = s.lines.filter((l) => l.bill_z);
  return [
    `Đơn ${s.sale_no}${s.sale_status === 'voided' ? ' (ĐÃ HUỶ)' : ''} · quầy ${s.quay} · ${s.business_date}`,
    `Người bán: ${s.created_by_name || s.created_by}`, `Khách: ${[s.partner_name || 'Khách lẻ', s.partner_phone].filter(Boolean).join(' · ')}`,
    ...main.map((l) => line(l, !l.is_gift && age.main.has(l.sku) ? ' [dưới 24 tháng]' : '')),
    ...(z.length ? [`Bill ${s.z_code}:`, ...z.map((l) => line(l, ` [${why(l)}]`))] : []),
    `Tổng: ${vnd(s.totals.total)}`, taxLine(state, row),
  ].join('\n');
}
