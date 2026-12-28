// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:36 PM Johnny Chu - Chu Hoàng Anh] P4-3 — màn quản trị "Gửi Kế toán" và "Kết nối Kế toán": lõi vẽ danh sách, lọc, xuất, chi tiết (defineEntity + defineScreen trên khung nhìn 0232).
//   Chỉ đọc; nút ở màn chi tiết gọi action đã có. Nhập khoá API không nằm ở đây: form sinh tự động sẽ trả giá trị vừa nhập ra màn.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';
import type { Tx } from '../ban-hang/nap.js';
import { ledgerPauseAction, ledgerResumeAction } from '../actions/ke-toan.js';
import { resend } from './gui-lai.js';
import { DELIVERY_STATUSES, type DeliveryStatus } from './trang-thai.js';

/** Trạng thái hiện ở màn: thêm `cancelling` (khung nhìn 0232) cho đơn đã huỷ mà Kế toán chưa xác nhận. */
const SHOWN = [...DELIVERY_STATUSES, 'cancelling'] as const;
const STATUS_LABELS: Record<DeliveryStatus | 'cancelling', string> = {
  not_configured: 'Không gửi (hệ khác ghi sổ)', queued: 'Chờ gửi', sending: 'Đang gửi', pending: 'Chờ Kế toán duyệt', posted: 'Đã ghi sổ', accepted_error: 'Kế toán giữ bản lỗi',
  rejected_retryable: 'Lỗi tạm, sẽ tự gửi lại', rejected_blocked: 'Bị chặn, cần sửa', unknown_timeout: 'Chưa rõ, đang tra lại', cancelled: 'Đã huỷ', cancelling: 'Đang huỷ ở Kế toán',
};

export const AccountingQueue = defineEntity({
  key: 'kiot.chung-tu-ke-toan', label: 'Chứng từ gửi Kế toán', class: 'ledger',
  storage: { table: 'kiot_accounting_queue' }, permissions: { read: 'kiot:ke-toan-xem' }, path: '/api/v1/kiot/chung-tu-ke-toan', defaultSort: 'priority',
  fields: {
    name: field.text('Số chứng từ', { search: true }),
    doc_type: field.enum('Loại', ['sale', 'sale_return', 'customer_payment', 'cash_transfer', 'transfer', 'stock_adjustment', 'manual_journal'], { valueLabels: { sale: 'Đơn bán', sale_return: 'Phiếu trả', customer_payment: 'Phiếu thu', cash_transfer: 'Chuyển tiền', transfer: 'Chuyển kho', stock_adjustment: 'Điều chỉnh kho', manual_journal: 'Phiếu kế toán' } }),
    business_date: field.date('Ngày bán'),
    status: field.enum('Trạng thái', SHOWN, { valueLabels: STATUS_LABELS }),
    error_code: field.text('Mã lỗi'),
    message: field.text('Lời báo'),
    priority: field.number('Ưu tiên (1 = cần xử lý)'),
    version: field.number('Phiên bản'),
    attempts: field.number('Lần thử'),
    doc_ref: field.text('Mã chứng từ'),
  },
});

/** Gửi lại đúng dòng đang mở ở màn. Không gửi được thì báo lỗi kèm lý do để người dùng thấy ngay. */
export const ledgerResendRowAction = defineAction({
  id: 'kiot.ke-toan.gui-lai-dong', title: 'Gửi lại', permission: 'kiot:ke-toan-gui', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }), output: z.object({ doc_ref: z.string(), result: z.string(), version: z.number(), message: z.string() }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ke-toan/hang-doi/:id/gui-lai' }, mcp: false, ai: 'deny' },
  async handler(ctx, { id }) {
    const tx = ctx.data.tx as unknown as Tx;
    const row = (await sql<{ doc_ref: string }>`SELECT doc_ref FROM kiot_accounting_delivery WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0];
    const r = row && await resend(tx, ctx.tenant.id, row.doc_ref);
    if (!r) throw Errors.notFound('chứng từ trong hàng đợi');
    if (r.result === 'refused') throw Errors.conflict(r.message, { code: r.code });
    return { doc_ref: r.doc_ref, result: r.result, version: r.version, message: r.message };
  },
});

export const AccountingConnection = defineEntity({
  key: 'kiot.ket-noi-ke-toan', label: 'Kết nối Kế toán', class: 'ledger',
  storage: { table: 'kiot_accounting_connection' }, permissions: { read: 'kiot:ke-toan-xem' }, path: '/api/v1/kiot/ket-noi-ke-toan', defaultSort: 'name',
  fields: {
    name: field.text('Đơn vị ở Kế toán'),
    base_url: field.text('Địa chỉ'),
    state: field.enum('Tình trạng', ['sending', 'paused', 'resting', 'off'], { valueLabels: { sending: 'Đang gửi', paused: 'Tạm dừng', resting: 'Tạm nghỉ vì Kế toán lỗi', off: 'Đã tắt' } }),
    pause_reason: field.text('Lý do tạm dừng'),
    failures: field.number('Lỗi liên tiếp'),
    last_ok: field.text('Lần gọi được gần nhất'),
  },
});

// 'form' chỉ để màn chi tiết có đủ trường và nhãn tiếng Việt của enum (web-shell 0.9.15 components.tsx:529 lấy nhãn từ form); không có nút thêm / sửa, thực thể lớp ledger không có action ghi.
export const AccountingQueueScreen = defineScreen({
  entity: 'kiot.chung-tu-ke-toan', views: ['list', 'form', 'detail'], searchable: ['name'], filters: ['status', 'doc_type', 'business_date'],
  columns: ['name', 'doc_type', 'business_date', 'status', 'error_code', 'message'], actions: [ledgerResendRowAction], export: true,
  menu: { group: 'kiot', label: 'Gửi Kế toán', order: 60 },
});
export const AccountingConnectionScreen = defineScreen({
  entity: 'kiot.ket-noi-ke-toan', views: ['list', 'form', 'detail'], actions: [ledgerPauseAction, ledgerResumeAction], menu: { group: 'kiot', label: 'Kết nối Kế toán', order: 61 },
});
