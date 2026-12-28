// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:37 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — phiếu chuyển tiền / nộp ngân hàng của cửa hàng (open-pos /cash-transfers, chứng từ cash_transfer của module pos).
//   Ngày phiếu luôn là hôm nay ở máy chủ. Lập xong là "Chờ kế toán xác nhận" và rút két ngay nếu không chọn ngân hàng gửi.
//   Sửa: phiếu chi nhánh mình gửi, lập hôm nay, Kế toán chưa xác nhận ⇒ cùng mã, version + 1. Kiot không ghi bút toán: phát kiot.cash-transfer.sent.
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { checkCashTransfer, DEFAULT_REASON, DEFAULT_RECV_REASON, defaultTransferNote, TRANSFER_SHIFTS, transferShift } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { fundBranch, fundLedger, today } from './nap.js';
import { listTills, lockShifts, tillOf } from './ket-quay.js';
import { branchOf, CN, rule } from './actions.js';
import { editable, listPhieu, loadCatalog, loadPhieu, pick, viewPhieu, type Muc, type Phieu } from './chuyen-tien-nap.js';

export const TransferRef = z.string().regex(/^kiot\.cash-transfer:[0-9A-HJKMNP-TV-Z]{26}$/);
const Ma = z.string().trim().max(40);
export const phieuOut = z.object({ transfer_ref: z.string(), transfer_no: z.string(), version: z.number(), from_code: z.string(), to_code: z.string(), from_bank: z.string(), to_bank: z.string(),
  amount: z.string(), transfer_date: z.string(), shift: z.string(), reason_code: z.string(), recv_reason_code: z.string(), description: z.string(), confirmed_by: z.string().nullable(),
  confirmed_at: z.string().nullable(), created_by: z.string(), from_label: z.string(), to_label: z.string(), from_bank_label: z.string(), to_bank_label: z.string(),
  status: z.enum(['pending', 'confirmed']), status_label: z.string(), can_edit: z.boolean(), quay: z.string() });
const muc = z.array(z.object({ code: z.string(), name: z.string() }));
const body = z.object({ from_code: Ma.optional().describe('Bỏ trống = chi nhánh của cửa hàng'), to_code: Ma.default(''), from_bank: Ma.default('').describe('Rỗng = tiền mặt két'),
  to_bank: Ma.default('').describe('Rỗng = nhận tiền mặt'), amount: z.string(), shift: z.enum(TRANSFER_SHIFTS).optional(), reason_code: Ma.default(''), recv_reason_code: Ma.default(''),
  description: z.string().trim().max(500).default(''),
  // [2026-12-28 06:00 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — két bị rút là két của quầy nào
  quay: Ma.default('').describe('Quầy có két bị rút tiền mặt. Bỏ trống: quầy duy nhất đang mở ca của chi nhánh; nhiều quầy đang mở ca thì phải chọn') });
type Body = z.infer<typeof body>;

const gio = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hour12: false }).format(new Date())) % 24;
/** Bỏ dấu, chữ thường: ô lọc của danh sách khớp như trang cũ (remove_accents + mb_strtolower). */
const bo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const lyDo = (list: readonly Muc[], code: string, macDinh: string) => (!code ? macDinh : list.length ? pick(list, code, 'Lý do').code : code);

/** Kiểm nội dung phiếu theo danh mục Kế toán; chi nhánh gửi phải có quầy ở Kiot. */
async function noiDung(tx: Tx, t: string, i: Body) {
  const from = await fundBranch(tx, t, i.from_code || undefined);
  if (!from) throw Errors.validation('Quầy chưa khai chi nhánh: khai mã chi nhánh ở Cài đặt quầy rồi lập phiếu.', { code: 'BRANCH_CODE_MISSING' });
  const amount = rule(() => checkCashTransfer({ from, to: i.to_code, amount: i.amount }));
  const dm = await loadCatalog(tx, t);
  return { dm, v: {
    from_code: pick(dm.branch, from, 'Chi nhánh').code, to_code: pick(dm.branch, i.to_code, 'Chi nhánh').code,
    from_bank: i.from_bank && pick(dm.bank, i.from_bank, 'Ngân hàng').code, to_bank: i.to_bank && pick(dm.bank, i.to_bank, 'Ngân hàng').code, amount,
    shift: i.shift ?? transferShift(gio()), reason_code: lyDo(dm.reason_payment, i.reason_code, DEFAULT_REASON), recv_reason_code: lyDo(dm.reason_receipt, i.recv_reason_code, DEFAULT_RECV_REASON),
    description: i.description } };
}
type Ctx = Parameters<typeof chuyenTienLapAction.handler>[0];
/** Lưu bản chứng từ và báo Kế toán: mỗi version một sự kiện. */
async function phat(ctx: Ctx, tx: Tx, p: Phieu) {
  const ledger = await fundLedger(tx, ctx.tenant.id, p.from_code);
  const { confirmed_at: _a, confirmed_by: _b, ...doc } = p;
  const snapshot = { ...doc, from_method: p.from_bank ? 'CK' : 'TM', to_method: p.to_bank ? 'CK' : 'TM' };
  const version = await ctx.documents.saveVersion(p.transfer_ref as never, snapshot);
  if (version !== p.version) throw Errors.conflict('Phiên bản chứng từ lệch với phiếu', { code: 'VERSION_MISMATCH', version, expected: p.version });
  await ctx.events.emit('kiot.cash-transfer.sent', { ...snapshot, ledger }, { subject: p.transfer_ref, version, dedupeKey: `${p.transfer_ref}@${version}` });
}

export const chuyenTienListAction = defineAction({
  id: 'kiot.quy.chuyen-tien.list', title: 'Danh sách phiếu chuyển tiền của chi nhánh',
  permission: 'kiot:quy-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ chi_nhanh: CN, code: z.string().optional(), from: z.string().optional(), to: z.string().optional(), status: z.string().optional(), date: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(200), offset: z.coerce.number().int().min(0).default(0) }),
  output: z.object({ chi_nhanh: z.string(), catalog_ready: z.boolean(), total: z.number(), rows: z.array(phieuOut) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/quy/chuyen-tien' }, mcp: true, ai: 'read' },
  branchOf,
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await fundBranch(tx, t, i.chi_nhanh), dm = await loadCatalog(tx, t);
    const rows = (cn ? await listPhieu(tx, t, cn) : []).map((p) => viewPhieu(p, dm, cn)).filter((r) =>
      ([[i.code, r.transfer_no], [i.from, r.from_label], [i.to, r.to_label], [i.status, r.status_label], [i.date, r.transfer_date]] as const).every(([q, v]) => !q?.trim() || bo(v).includes(bo(q.trim()))));
    return { chi_nhanh: cn, catalog_ready: dm.branch.length > 0, total: rows.length, rows: rows.slice(i.offset, i.offset + i.limit) };
  },
});

export const chuyenTienFormAction = defineAction({
  id: 'kiot.quy.chuyen-tien.form', title: 'Mặc định và danh mục cho phiếu chuyển tiền',
  permission: 'kiot:quy-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ chi_nhanh: CN, transfer_ref: TransferRef.optional() }),
  output: z.object({ branches: muc, banks: muc, reasons_payment: muc, reasons_receipt: muc, shifts: z.array(z.string()), catalog_ready: z.boolean(),
    defaults: z.object({ from_code: z.string(), shift: z.string(), date: z.string(), reason_code: z.string(), recv_reason_code: z.string(), description: z.string() }),
    tills: z.array(z.object({ code: z.string(), name: z.string(), branch: z.string(), open: z.boolean() })), editing: phieuOut.nullable() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/quy/chuyen-tien/form' }, mcp: false, ai: 'deny' },
  branchOf,
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await fundBranch(tx, t, i.chi_nhanh), dm = await loadCatalog(tx, t), now = today();
    const p = i.transfer_ref ? await loadPhieu(tx, t, i.transfer_ref) : null;
    if (p && p.from_code !== cn && p.to_code !== cn) throw Errors.notFound(`phiếu chuyển tiền ${i.transfer_ref}`);
    const me = dm.branch.find((b) => b.code === cn);
    return {
      branches: dm.branch, banks: dm.bank, shifts: [...TRANSFER_SHIFTS], catalog_ready: dm.branch.length > 0,
      reasons_payment: dm.reason_payment.length ? dm.reason_payment : [{ code: DEFAULT_REASON, name: 'Phiếu Chi chuyển tiền' }],
      reasons_receipt: dm.reason_receipt.length ? dm.reason_receipt : [{ code: DEFAULT_RECV_REASON, name: 'Phiếu Thu chuyển tiền' }],
      defaults: { from_code: me?.code ?? '', shift: transferShift(gio()), date: now, reason_code: DEFAULT_REASON, recv_reason_code: DEFAULT_RECV_REASON, description: me ? defaultTransferNote(me, now) : '' },
      tills: await listTills(tx, t), editing: p && viewPhieu(p, dm, cn),
    };
  },
});

export const chuyenTienLapAction = defineAction({
  id: 'kiot.quy.chuyen-tien.lap', title: 'Lập phiếu chuyển tiền / nộp ngân hàng',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: body, output: phieuOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/chuyen-tien', status: 201 }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => branchOf(ctx, { chi_nhanh: i.from_code || undefined }),
  evidence: { objectType: 'kiot.cash-transfer', objectId: (_i, o) => o.transfer_ref },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, { dm, v } = await noiDung(tx, t, i), date = today(), who = ctx.actor.id;
    const ref = `kiot.cash-transfer:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`;
    const k = await tillOf(tx, t, { branch: v.from_code, quay: i.quay, cash: !v.from_bank, at: null }), open = await lockShifts(tx, t, [k.ca_id]);
    const no = await ctx.documents.nextNumber('CT', { date });
    await sql`INSERT INTO kiot_quy_chuyen (tenant_id, transfer_ref, transfer_no, from_code, to_code, from_bank, to_bank, amount, transfer_date, shift, reason_code, recv_reason_code, description, quay_id, ca_id, created_by, updated_by)
      VALUES (${t}::bigint, ${ref}, ${no}, ${v.from_code}, ${v.to_code}, ${v.from_bank}, ${v.to_bank}, ${v.amount}::numeric, ${date}::date, ${v.shift}, ${v.reason_code}, ${v.recv_reason_code},
        ${v.description}, ${k.quay_id}::bigint, ${k.ca_id && open.has(k.ca_id) ? k.ca_id : null}::bigint, ${who}, ${who})`.execute(tx);
    const p = await loadPhieu(tx, t, ref);
    await phat(ctx, tx, p);
    return viewPhieu(p, dm, p.from_code);
  },
});

export const chuyenTienSuaAction = defineAction({
  id: 'kiot.quy.chuyen-tien.sua', title: 'Sửa phiếu chuyển tiền trong ngày',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: body.extend({ transfer_ref: TransferRef, version: z.number().int().min(1).describe('Bản đang sửa; bản khác đã lưu trước ⇒ 409') }), output: phieuOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/chuyen-tien/sua' }, mcp: false, ai: 'deny' },
  // cả chi nhánh gửi cũ và mới phải trong phạm vi của người sửa
  branchOf: async (ctx, i) => {
    const cu = await loadPhieu(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.transfer_ref);
    return [cu.from_code, ...(i.from_code ? [i.from_code] : [])];
  },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cu = await loadPhieu(tx, t, i.transfer_ref, true);
    if (!editable(cu)) throw Errors.conflict('Chỉ sửa được phiếu lập hôm nay, đang chờ và kế toán chưa xác nhận nhận tiền.', { code: 'TRANSFER_LOCKED' });
    if (cu.version !== i.version) throw Errors.conflict('Phiếu vừa được sửa ở nơi khác, tải lại rồi sửa tiếp.', { code: 'VERSION_STALE', version: cu.version });
    const { dm, v } = await noiDung(tx, t, { ...i, from_code: i.from_code || cu.from_code, shift: i.shift ?? (cu.shift as Body['shift']) });
    await fundLedger(tx, t, cu.from_code);
    // cùng quầy thì giữ nguyên ca đã ghi, kể cả ca đã chốt (biên bản không đổi); đổi quầy thì ca đang mở của quầy mới, mở trước lúc lập phiếu
    const cur = (await sql<{ quay_id: string | null; ca_id: string | null; at: Date }>`SELECT quay_id::text, ca_id::text, created_at AS at FROM kiot_quy_chuyen WHERE tenant_id = ${t}::bigint AND transfer_ref = ${i.transfer_ref}`.execute(tx)).rows[0]!;
    const same = cur.quay_id !== null && v.from_code === cu.from_code && (!i.quay || i.quay === cu.quay);
    const k = same ? cur : await tillOf(tx, t, { branch: v.from_code, quay: i.quay, cash: !v.from_bank, at: cur.at }), open = await lockShifts(tx, t, [cur.ca_id, k.ca_id]);
    await sql`UPDATE kiot_quy_chuyen SET version = version + 1, from_code = ${v.from_code}, to_code = ${v.to_code}, from_bank = ${v.from_bank}, to_bank = ${v.to_bank}, amount = ${v.amount}::numeric,
        shift = ${v.shift}, reason_code = ${v.reason_code}, recv_reason_code = ${v.recv_reason_code}, description = ${v.description}, quay_id = ${k.quay_id}::bigint, ca_id = ${same || (k.ca_id && open.has(k.ca_id)) ? k.ca_id : null}::bigint, updated_by = ${ctx.actor.id}, updated_at = now()
      WHERE tenant_id = ${t}::bigint AND transfer_ref = ${i.transfer_ref}`.execute(tx);
    const p = await loadPhieu(tx, t, i.transfer_ref);
    await phat(ctx, tx, p);
    return viewPhieu(p, dm, p.from_code);
  },
});
