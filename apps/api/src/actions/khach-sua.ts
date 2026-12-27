// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — thêm khách không cần đơn và sửa khách tại quầy (open-pos includes/class-tgs-pos-customer-gateway.php:45-50, 95, 176). Ai bán được là thêm được; sửa cần cửa hàng bật công tắc.
//   POS ghi sang danh mục của Kế toán. Kiot giữ ở bảng riêng vì action của module này không ghi được danh mục đối tác của lõi.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { normalizePhone, WALK_IN } from '@open-kiot/retail-kernel';
import { CUSTOMER_EDIT_KEY, switchOn } from '../ban-hang/cai-dat.js';
import { addCustomer, editCustomer, type Profile } from '../ban-hang/ho-so-khach.js';
import { blockedPartner, findCustomers, partnerExists, type Customer } from '../ban-hang/khach.js';
import type { Tx } from '../ban-hang/nap.js';
import { customer, CODE } from './khach.js';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const realDay = (d: string) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d && d >= '1900-01-01' && d <= today(); };
/** Trống = không khai / giữ giá trị cũ. */
const opt = (s: z.ZodString) => z.union([z.literal(''), s]).default('');
const info = {
  address: z.string().trim().max(500).default(''),
  tax_code: opt(z.string().regex(/^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})$/, 'Mã số thuế có 10 số, 12 số (căn cước) hoặc 13 số (chi nhánh)')),
  email: opt(z.string().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email chưa đúng dạng')),
  birthday: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày sinh dạng YYYY-MM-DD')),
};
type Info = { address: string; tax_code: string; email: string; birthday: string };
function profile(i: Info): Profile {
  if (i.birthday && !realDay(i.birthday)) throw Errors.validation('Ngày sinh không có thật hoặc ở tương lai', { code: 'BAD_BIRTHDAY', field: 'birthday' });
  const { birthday, ...rest } = i;
  return { address: rest.address, tax_code: rest.tax_code, email: rest.email, ...(birthday ? { birthday } : {}) };
}
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
const byCode = async (ctx: ActionContext, code: string): Promise<Customer | undefined> => (await findCustomers(txOf(ctx), ctx.tenant.id, { code }))[0];
const common = { permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'] } as const;

export const customerCreateAction = defineAction({
  ...common, sideEffects: ['documents'], id: 'kiot.customer.create', title: 'Thêm khách mới tại quầy (không cần đơn)',
  input: z.object({ phone: z.string().trim().max(20), name: z.string().trim().max(200).default(''), ...info }),
  output: z.object({ status: z.enum(['exists', 'new']), customer, message: z.string() }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/khach' }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, phone = normalizePhone(i.phone), more = profile(i);
    if (!i.name) throw Errors.validation('Thiếu tên khách', { code: 'MISSING_NAME', field: 'name' });
    if (!/^0\d{9}$/.test(phone)) throw Errors.validation('SĐT khách phải có 10 số, bắt đầu bằng 0', { code: 'BAD_PHONE', field: 'phone' });
    const find = async () => (await findCustomers(tx, t, { phone }))[0];
    let old = await find();
    if (!old) {
      const bad = await blockedPartner(tx, t, phone);
      if (bad) throw Errors.conflict(`SĐT ${phone} thuộc ${bad.name} (${bad.code}) đang lưu trữ hoặc là nhà cung cấp: nhờ quản lý mở lại ở danh mục`, { code: 'PARTNER_UNUSABLE', partner_code: bad.code });
      if (await addCustomer(tx, t, { code: phone, name: i.name, phone, ...more }, ctx.actor)) return { status: 'new' as const, customer: (await byCode(ctx, phone))!, message: `Đã thêm khách ${i.name} (${phone})` };
      old = (await find())!;
    } else if (!old.in_catalog) await addCustomer(tx, t, { ...more, code: old.code, name: old.name, phone: old.phone }, ctx.actor); // khách chỉ có trên đơn cũ: vào hồ sơ, giữ tên cũ
    return { status: 'exists' as const, customer: (await byCode(ctx, old.code))!, message: `Khách đã có: SĐT ${phone} thuộc khách ${old.name} (${old.code}), không tạo mới` };
  },
});

export const customerUpdateAction = defineAction({
  ...common, sideEffects: ['documents'], id: 'kiot.customer.update', title: 'Sửa thông tin khách tại quầy (không đổi SĐT)',
  input: z.object({ code: CODE, name: z.string().trim().max(200).default(''), ...info }), output: customer,
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/khach/:code' }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, more = profile(i);
    if (!i.name) throw Errors.validation('Thiếu tên khách', { code: 'MISSING_NAME', field: 'name' });
    if (!(await switchOn(tx as never, t, CUSTOMER_EDIT_KEY))) throw Errors.forbidden('Cửa hàng chưa bật sửa thông tin khách tại máy bán');
    const c = await byCode(ctx, i.code); // khách lẻ không nằm trong hồ sơ
    if (!c) {
      if (i.code !== WALK_IN && await partnerExists(tx, t, i.code)) throw Errors.conflict(`${i.code} đang lưu trữ hoặc không phải khách hàng: nhờ quản lý sửa ở danh mục`, { code: 'PARTNER_UNUSABLE', partner_code: i.code });
      throw Errors.notFound(`khách ${i.code}`);
    }
    await editCustomer(tx, t, c, { ...more, name: i.name }, ctx.actor);
    return (await byCode(ctx, i.code))!;
  },
});
