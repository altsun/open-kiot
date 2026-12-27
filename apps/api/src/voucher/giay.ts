// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:33 AM Johnny Chu - Chu Hoàng Anh] L3-VOUCHER-GIAY — thu bằng voucher giấy: loại quầy được nhận, kiểm số tờ, chụp vào đơn. Tiền là một dòng thanh toán VOUCHER, tham chiếu "<mã loại>*<số tờ>" để nối dòng thu với bản chụp.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { checkPaper, type PaymentInput } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { VOUCHER_METHOD } from './tren-don.js';

interface Loai { code: string; name: string; denomination: string; ledger: string }
const loaiNhan = async (tx: Tx, t: string, chiNhanh: string): Promise<Loai[]> => (await sql<Loai>`SELECT ma AS code, ten AS name, menh_gia::text AS denomination, hinh_thuc_kt AS ledger FROM kiot_voucher_giay
  WHERE tenant_id = ${t}::bigint AND dang_dung AND chi_nhanh IN ('', ${chiNhanh}) ORDER BY menh_gia, ma`.execute(tx)).rows;

/** Khoản thu kèm loại voucher giấy đã kiểm; dòng khác giữ nguyên. */
export type PaidIn = PaymentInput & { paper?: Loai & { count: number } };
export type PaperIn = PaymentInput & { voucher_type?: string; voucher_count?: number };
/** Kiểm các phần thu bằng voucher giấy theo loại chi nhánh đang nhận, trước khi khớp tổng. */
export async function takePaper(tx: Tx, t: string, chiNhanh: string, payments: readonly PaperIn[]): Promise<PaidIn[]> {
  const co = payments.some((p) => p.voucher_type !== undefined) ? new Map((await loaiNhan(tx, t, chiNhanh)).map((x) => [x.code, x])) : new Map<string, Loai>();
  return payments.map(({ voucher_type: type, voucher_count: count, ...p }) => {
    if (type === undefined && count === undefined) return p;
    if (p.method !== VOUCHER_METHOD) throw Errors.validation('Chỉ dòng voucher có loại và số tờ', { code: 'VOUCHER_COUNT' });
    const x = co.get(type ?? '');
    if (!x) throw Errors.validation(`Cửa hàng không nhận voucher giấy "${type ?? ''}"`, { code: 'VOUCHER_TYPE_UNKNOWN', voucher_type: type ?? '' });
    checkPaper(x, p.amount, count ?? 0);
    return { ...p, paperType: x.code, reference: `${x.code}*${count}`, paper: { ...x, count: count! } };
  });
}

/** Chụp loại, số tờ và hình thức kế toán vào đơn; hình thức kế toán trống thì gửi mã VOUCHER chung. */
export async function recordPaper(tx: Tx, t: string, docRef: string, payments: readonly PaidIn[]): Promise<void> {
  for (const p of payments) if (p.paper) await sql`INSERT INTO kiot_sale_voucher (tenant_id, sale_id, kind, code, name, amount, shares, payment_method, sheets)
    SELECT ${t}::bigint, s.id, 'paper', ${p.reference}, ${p.paper.name}, ${p.amount}::numeric, '{}'::jsonb, ${p.paper.ledger}, ${p.paper.count} FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef}`.execute(tx);
}
export const paperOut = z.object({ name: z.string(), count: z.number(), denomination: z.string() });
/** Phần "loại × số tờ" của một dòng thu, chỉ có ở voucher giấy. */
export const viewPaper = (p: PaidIn | undefined): { voucher?: z.infer<typeof paperOut> } => (p?.paper ? { voucher: { name: p.paper.name, count: p.paper.count, denomination: money(p.paper.denomination) } } : {});

export const paperVoucherTypesAction = defineAction({
  id: 'kiot.voucher.paper-types', title: 'Loại voucher giấy quầy được nhận', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/) }), output: z.object({ items: z.array(z.object({ code: z.string(), name: z.string(), denomination: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/voucher-giay' }, mcp: false, ai: 'read' },
  branchOf: async (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, quay = await loadQuay(tx, ctx.tenant.id, i.quay);
    await assertCounterStaff(tx, ctx.tenant.id, quay.code, ctx.actor.id);
    return { items: (await loaiNhan(tx, ctx.tenant.id, quay.chiNhanh)).map(({ code, name, denomination }) => ({ code, name, denomination: money(denomination) })) };
  },
});
