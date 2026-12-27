// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — xuất sổ quỹ ra tệp Excel (bảng HTML đuôi .xls như open-pos@104b3075 class-tgs-pos-ajax-cash-fund.php:172 export).
//   Trả nội dung tệp trong JSON để màn tải xuống; số liệu đúng bằng màn sổ quỹ vì đọc từ cùng một lệnh.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { viNumber } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { branchOf, quySoAction } from './actions.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const vn = (d: string) => d.split('-').reverse().join('/');
// ô chữ khai kiểu văn bản: diễn giải bắt đầu bằng "=" không thành công thức
const o = (s: string) => `<td style="mso-number-format:'\\@'">${esc(s)}</td>`;
const bang = (cot: string[], dong: string[][]) => `<table border="1"><tr>${cot.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${dong.map((d) => `<tr>${d.map(o).join('')}</tr>`).join('')}</table>`;

export const quyXuatAction = defineAction({
  id: 'kiot.quy.xuat', title: 'Xuất sổ quỹ két ra Excel', permission: 'kiot:quy-xem', effect: 'read', idempotency: 'natural', input: quySoAction.input,
  output: z.object({ filename: z.string(), content_type: z.string(), content: z.string() }), expose: { http: { method: 'GET', path: '/api/v1/kiot/quy/xuat-excel' }, mcp: false, ai: 'deny' }, branchOf,
  async handler(ctx, input) {
    const s = await quySoAction.handler(ctx, input), ten = (await sql<{ name: string }>`SELECT name FROM tenants WHERE id = ${ctx.tenant.id}::bigint`.execute(ctx.data.tx as unknown as Tx)).rows[0]!.name;
    const luc = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(new Date()), slug = `${ten}-${s.chi_nhanh}`.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const content = `<html><head><meta charset="utf-8"></head><body><h3>SỔ QUỸ TIỀN MẶT — ${esc(ten)}${s.chi_nhanh ? ` · ${esc(s.chi_nhanh)}` : ''}</h3><p>Kỳ: ${vn(s.from)} đến ${vn(s.to)}</p><p>Ngày mở sổ: ${vn(s.open_date)}</p>`
      + `<p>Tiền mặt đang giữ trong két: ${viNumber(s.balance)}đ</p><p>Tình trạng: ${esc(s.status.label)}</p><h4>1. Sổ quỹ theo ngày</h4>`
      + bang(['Ngày', 'Tồn đầu ngày', 'Doanh thu tiền mặt', 'Thu tiền thủ công', 'Hoàn tiền khách', 'Nộp tiền ngân hàng', 'Chi tiền thủ công', 'Tồn cuối ngày'],
        [...s.rows].sort((a, b) => (a.date < b.date ? 1 : -1)).map((r) => [vn(r.date), ...[r.opening, r.cash_sale, r.manual_in, r.cash_refund, r.deposit, r.manual_out, r.closing].map(viNumber)]))
      + '<h4>2. Lịch sử quỹ</h4>' + bang(['Mã', 'Ngày', 'Loại', 'Vào quỹ', 'Ra quỹ', 'Diễn giải', 'Người ghi'],
        s.entries.map((e) => [e.entry_code, vn(e.entry_date), e.type_label, e.direction === 'out' ? '' : viNumber(e.amount), e.direction === 'out' ? viNumber(e.amount) : '', e.note, e.created_by]))
      + '<h4>3. Phiếu chuyển quỹ đi ngân hàng</h4>' + bang(['Mã phiếu', 'Ngày', 'Số tiền', 'Diễn giải'], s.vouchers.map((p) => [p.code, vn(p.date), viNumber(p.amount), p.note]))
      + `<p>Xuất lúc ${luc} bởi ${esc(ctx.actor.name ?? ctx.actor.id)}</p></body></html>`;
    return { filename: `so-quy-${slug}-${s.from.replaceAll('-', '')}-${s.to.replaceAll('-', '')}.xls`, content_type: 'application/vnd.ms-excel; charset=utf-8', content };
  },
});
