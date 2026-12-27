// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — đọc, ghi cấu hình nhận tiền QR của một chi nhánh. Ảnh vào kho tệp của lõi; gửi ảnh mới thì ảnh cũ được gỡ, vẫn giữ để tra.
import { sql } from 'kysely';
import { z } from 'zod';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { documents } from '@bizcity/platform/core/documents';
import { Errors } from '@bizcity/platform/core/errors';
import { findQrBank, normalizePhone, qrAccountNumber, qrImageProblem, qrImageType, qrMissing, QR_REQUIRED_LABEL } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

const text = (max: number) => z.string().trim().max(max).default('');
/** Hai ảnh tối đa 8MB mỗi ảnh, gửi dạng base64. */
export const QR_BODY_LIMIT = 24 * 1024 * 1024;
const image = z.object({ file_name: z.string().trim().min(1).max(200), data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Ảnh gửi dạng base64') });
export const configIn = z.object({
  submitter_name: text(190), contact_phone: text(50), submitter_role: text(120), bill_shop_name: text(255), bill_address: text(255), bill_phone: text(50),
  bank_bin: text(6), account_number: text(50), account_holder: text(190), shop_note: text(2000),
  /** Không gửi = giữ ảnh đã gửi lần trước. */
  qr_image: image.optional(), bill_image: image.optional(),
  /** Người gửi cam kết thông tin đúng của cửa hàng. */
  confirm: z.boolean().default(false),
});
export const configOut = z.object({
  id: z.string(), branch: z.string(), has_qr: z.boolean(), has_bill: z.boolean(), submitter_name: z.string(), submitter_role: z.string(), contact_phone: z.string(),
  bill_shop_name: z.string(), bill_address: z.string(), bill_phone: z.string(), bank_bin: z.string(), bank_code: z.string(), bank_name: z.string(), account_number: z.string(), account_holder: z.string(), shop_note: z.string(),
  submitted_by_name: z.string(), submitted_at: z.string(), submit_count: z.number(), status: z.enum(['pending', 'approved', 'rejected']), admin_note: z.string(), reviewed_by_name: z.string(), reviewed_at: z.string().nullable(),
});
export type ConfigOut = z.infer<typeof configOut>;

type Row = Omit<ConfigOut, 'submitted_at' | 'reviewed_at' | 'has_qr' | 'has_bill' | 'bank_code' | 'bank_name'> & { submitted_at: Date; reviewed_at: Date | null; qr_image_id: string | null; bill_image_id: string | null };
const COLS = sql`id::text, chi_nhanh AS branch, qr_image_id::text, bill_image_id::text, submitter_name, submitter_role, contact_phone, bill_shop_name, bill_address, bill_phone, bank_bin, account_number, account_holder, shop_note,
  submitted_by_name, submitted_at, submit_count, status, admin_note, reviewed_by_name, reviewed_at`;
const view = ({ qr_image_id, bill_image_id, ...r }: Row): ConfigOut => ({ ...r, has_qr: qr_image_id !== null, has_bill: bill_image_id !== null, bank_code: findQrBank(r.bank_bin)?.code ?? '', bank_name: findQrBank(r.bank_bin)?.name ?? '',
  submitted_at: r.submitted_at.toISOString(), reviewed_at: r.reviewed_at?.toISOString() ?? null });
const refOf = (id: string) => `kiot.qr-config:${id}`;

export async function configOf(tx: Tx, t: string, branch: string): Promise<ConfigOut | null> {
  const r = (await sql<Row>`SELECT ${COLS} FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${branch}`.execute(tx)).rows[0];
  return r ? view(r) : null;
}
/** Mọi cấu hình đã gửi, theo chi nhánh; `scope` null = mọi chi nhánh. */
export const allConfigs = async (tx: Tx, t: string, scope: readonly string[] | null): Promise<Map<string, ConfigOut>> => new Map((await sql<Row>`SELECT ${COLS} FROM kiot_qr_config
  WHERE tenant_id = ${t}::bigint AND (${scope === null} OR chi_nhanh = ANY(${[...(scope ?? [])]}::text[]))`.execute(tx)).rows.map((r) => [r.branch, view(r)]));
export const configBranch = async (tx: Tx, t: string, id: string): Promise<string | null> =>
  (await sql<{ b: string }>`SELECT chi_nhanh AS b FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0]?.b || null;

const LABEL = { qr_image: QR_REQUIRED_LABEL.qr_image, bill_image: QR_REQUIRED_LABEL.bill_image } as const;
type Which = keyof typeof LABEL;
/** Gửi hoặc gửi lại: luôn về chờ duyệt, vì bản đã duyệt không còn là bản đang lưu. */
export async function submitConfig(ctx: ActionContext, branch: string, i: z.infer<typeof configIn>): Promise<ConfigOut> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
  const files = (['qr_image', 'bill_image'] as const).flatMap((which) => { const f = i[which]; return f ? [{ which, name: f.file_name, data: Buffer.from(f.data, 'base64') }] : []; });
  for (const f of files) {
    const bad = qrImageProblem(`${LABEL[f.which]} ("${f.name}")`, f.data);
    if (bad) throw Errors.validation(bad, { code: 'QR_IMAGE', field: f.which });
  }
  // hai máy cùng gửi cho một cửa hàng thì xếp hàng, bản sau thấy ảnh của bản trước
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.qr-config:${t}:${branch}`}, 0))`.execute(tx);
  const old = (await sql<Row>`SELECT ${COLS} FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${branch} FOR UPDATE`.execute(tx)).rows[0];
  const missing = qrMissing({ ...i, qr_image: !!i.qr_image || !!old?.qr_image_id, bill_image: !!i.bill_image || !!old?.bill_image_id });
  if (missing.length) throw Errors.validation(`Còn thiếu: ${missing.map((k) => QR_REQUIRED_LABEL[k].toLowerCase().replace('qr', 'QR')).join(', ')}.`, { code: 'QR_MISSING', missing });
  if (!i.confirm) throw Errors.validation('Vui lòng tích vào ô cam kết các thông tin trên là đúng.', { code: 'QR_NOT_CONFIRMED', field: 'confirm' });
  const bank = i.bank_bin === '' ? null : findQrBank(i.bank_bin);
  if (i.bank_bin !== '' && !bank) throw Errors.validation('Ngân hàng không có trong danh sách nhận QR: chọn lại', { code: 'QR_BANK', field: 'bank_bin' });
  const v = { ...i, contact_phone: normalizePhone(i.contact_phone) || i.contact_phone, account_number: qrAccountNumber(i.account_number).slice(0, 30) };
  const id = (await sql<{ id: string }>`INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, bill_shop_name, bill_address, bill_phone, bank_bin, account_number, account_holder, shop_note, submitted_by, submitted_by_name)
    VALUES (${t}::bigint, ${branch}, ${v.submitter_name}, ${v.submitter_role}, ${v.contact_phone}, ${v.bill_shop_name}, ${v.bill_address}, ${v.bill_phone}, ${v.bank_bin}, ${v.account_number}, ${v.account_holder}, ${v.shop_note}, ${ctx.actor.id}, ${ctx.actor.name ?? ''})
    ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET submitter_name = EXCLUDED.submitter_name, submitter_role = EXCLUDED.submitter_role, contact_phone = EXCLUDED.contact_phone, bill_shop_name = EXCLUDED.bill_shop_name,
      bill_address = EXCLUDED.bill_address, bill_phone = EXCLUDED.bill_phone, bank_bin = EXCLUDED.bank_bin, account_number = EXCLUDED.account_number, account_holder = EXCLUDED.account_holder, shop_note = EXCLUDED.shop_note,
      submitted_by = EXCLUDED.submitted_by, submitted_by_name = EXCLUDED.submitted_by_name, submitted_at = now(), submit_count = kiot_qr_config.submit_count + 1, status = 'pending', reviewed_by = '', reviewed_by_name = '', reviewed_at = NULL
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  const ids: Partial<Record<Which, string>> = {};
  for (const f of files) ids[f.which] = (await ctx.documents.attach(refOf(id) as never, { fileName: f.name, contentType: qrImageType(f.data)!, data: f.data }, { kind: f.which.replace('_', '-') })).id;
  const qr = ids.qr_image ?? old?.qr_image_id ?? null, bill = ids.bill_image ?? old?.bill_image_id ?? null;
  await sql`UPDATE kiot_qr_config SET qr_image_id = ${qr}::bigint, bill_image_id = ${bill}::bigint WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx);
  for (const was of [old?.qr_image_id, old?.bill_image_id]) if (was && was !== qr && was !== bill) await documents.archiveAttachment(ctx.data.tx, t, was, ctx.actor.id);
  return (await configOf(tx, t, branch))!;
}

export async function reviewConfig(ctx: ActionContext, i: { id: string; status: 'approved' | 'rejected'; note: string; submit_count: number }): Promise<ConfigOut> {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
  const r = (await sql<Row>`SELECT ${COLS} FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND id = ${i.id}::bigint FOR UPDATE`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound('cấu hình QR');
  if (r.submit_count !== i.submit_count) throw Errors.conflict('Cửa hàng vừa gửi lại thông tin: tải lại rồi xem bản mới', { code: 'QR_RESUBMITTED', submit_count: r.submit_count });
  if (i.status === 'rejected' && i.note === '') throw Errors.validation('Ghi lý do để cửa hàng biết cần gửi lại gì', { code: 'QR_NOTE_REQUIRED', field: 'note' });
  if (i.status === 'approved' && !(r.qr_image_id && r.bill_image_id)) throw Errors.conflict('Cửa hàng chưa gửi đủ hai ảnh: yêu cầu gửi lại thay vì đồng ý', { code: 'QR_MISSING' });
  await sql`UPDATE kiot_qr_config SET status = ${i.status}, admin_note = ${i.note}, reviewed_by = ${ctx.actor.id}, reviewed_by_name = ${ctx.actor.name ?? ''}, reviewed_at = now() WHERE tenant_id = ${t}::bigint AND id = ${i.id}::bigint`.execute(tx);
  return (await configOf(tx, t, r.branch))!;
}

export async function readImage(tx: Tx, t: string, id: string, which: Which): Promise<{ file_name: string; content_type: string; data: string }> {
  const r = (await sql<{ a: string | null }>`SELECT ${sql.ref(which === 'qr_image' ? 'qr_image_id' : 'bill_image_id')}::text AS a FROM kiot_qr_config WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0];
  if (!r?.a) throw Errors.notFound(LABEL[which].toLowerCase());
  const f = await documents.readAttachment(tx as never, t, r.a);
  return { file_name: f.fileName, content_type: f.contentType, data: f.data.toString('base64') };
}
