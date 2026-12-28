// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:53 PM Johnny Chu - Chu Hoàng Anh] L2-KH — khách tại quầy: tìm, kiểm khách mới, lịch sử mua (open-ketoan modules/pos/api/actions/customer-{search,check,orders}.ts). Người bán được là dùng được (POS: pos:sell).
//   Khách mới không ghi riêng vào danh mục: đi cùng đơn đầu tiên (mã = SĐT), như customer-check.ts:6-9. Action của module khác không phát được sự kiện catalog.* và thu ngân không có catalog:write; quản lý thêm / sửa đủ thông tin bằng catalog.partner.*.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { normalizePhone } from '@open-kiot/retail-kernel';
import { blockedPartner, customerOrders, findCustomers, type Customer } from '../ban-hang/khach.js';
import { money } from '../ban-hang/doc.js';
import { tierNames } from '../diem/so-diem.js';
import type { Tx } from '../ban-hang/nap.js';

export const customer = z.object({ code: z.string(), name: z.string(), phone: z.string(), address: z.string(), tax_code: z.string(), email: z.string(), birthday: z.string().nullable(), in_catalog: z.boolean(),
  order_count: z.number(), total_spent: z.string(), credit_sold: z.string(), last_order_at: z.string().nullable() });
export const CODE = z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export const customerSearchAction = defineAction({
  id: 'kiot.customer.search', title: 'Tìm khách tại quầy (SĐT, tên không dấu, mã)',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ q: z.string().trim().max(100).default(''), today: z.enum(['0', '1']).default('0'), limit: z.coerce.number().int().min(1).max(200).default(20) }),
  /** `tier` = tên hạng thành viên; '' khi cửa hàng chưa khai chương trình điểm. */
  output: z.object({ items: z.array(customer.extend({ tier: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/khach' }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, found = await findCustomers(tx, t, { q: i.q, limit: i.limit, ...(i.today === '1' ? { day: today() } : {}) });
    const tiers = await tierNames(tx, t, found.map((c) => c.code));
    return { items: found.map((c) => ({ ...c, tier: tiers.get(c.code) ?? '' })) };
  },
});

export const customerCheckAction = defineAction({
  id: 'kiot.customer.check', title: 'Kiểm khách mới tại quầy (trùng SĐT thì mở khách cũ)',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ phone: z.string().trim().max(20), name: z.string().trim().max(200).default('') }),
  output: z.object({ status: z.enum(['exists', 'new']), customer, message: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/khach/kiem' }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, phone = normalizePhone(i.phone);
    if (!/^0\d{9}$/.test(phone)) throw Errors.validation('SĐT khách phải có 10 số, bắt đầu bằng 0', { code: 'BAD_PHONE', field: 'phone' });
    if (!i.name) throw Errors.validation('Thiếu tên khách', { code: 'MISSING_NAME', field: 'name' });
    const old = (await findCustomers(tx, t, { phone }))[0];
    if (old) return { status: 'exists' as const, customer: old, message: `SĐT ${phone} đã thuộc khách ${old.name} (${old.code}): không tạo mới, dùng khách này` };
    const bad = await blockedPartner(tx, t, phone);
    if (bad) throw Errors.conflict(`SĐT ${phone} thuộc ${bad.name} (${bad.code}) đang lưu trữ hoặc là nhà cung cấp: nhờ quản lý mở lại ở danh mục`, { code: 'PARTNER_UNUSABLE', partner_code: bad.code });
    return { status: 'new' as const, message: `Khách mới ${i.name} (${phone}): lưu cùng đơn đầu tiên`,
      customer: { code: phone, name: i.name, phone, address: '', tax_code: '', email: '', birthday: null, in_catalog: false, order_count: 0, total_spent: '0', credit_sold: '0', last_order_at: null } };
  },
});

export const customerOrdersAction = defineAction({
  id: 'kiot.customer.orders', title: 'Lịch sử mua của khách',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ code: CODE, page: z.coerce.number().int().min(1).max(100000).default(1), page_size: z.coerce.number().int().min(1).max(200).default(20) }),
  output: z.object({ customer, total: z.number(), sum_total: z.string(), page: z.number(), page_size: z.number(), items: z.array(z.object({ sale_id: z.string(), sale_no: z.string(), quay: z.string(), business_date: z.string(),
    created_at: z.string(), created_by_name: z.string(), sale_status: z.string(), total: z.string(), paid_total: z.string(), debt: z.string(), debt_remaining: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/khach/:code/don' }, mcp: false, ai: 'read' },
  async handler(ctx, { code, page, page_size }) {
    const tx = ctx.data.tx as unknown as Tx, c: Customer | undefined = (await findCustomers(tx, ctx.tenant.id, { code }))[0];
    if (!c) throw Errors.notFound(`khách ${code}`);
    const r = await customerOrders(tx, ctx.tenant.id, code, page, page_size);
    return { customer: c, total: r.total, sum_total: r.sum_total, page, page_size,
      items: r.rows.map((o) => ({ ...o, created_at: o.created_at.toISOString(), total: money(o.total), paid_total: money(o.paid_total), debt: money(o.debt), debt_remaining: money(o.debt_remaining) })) };
  },
});
