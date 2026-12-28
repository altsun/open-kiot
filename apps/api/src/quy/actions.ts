// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két theo chi nhánh (open-pos /cash-fund: GET state, POST entry, DELETE entry, POST settings).
//   kiot.quy.so: số dư hiện tại, tình trạng quỹ, sổ theo ngày, tổng kỳ, khoản ghi tay trong kỳ. Mặc định 30 ngày tới hôm nay.
//   kiot.quy.ghi / kiot.quy.xoa: khoản ghi tay (chỉ thêm, xoá mềm một lần) — phát sự kiện kiot.fund.entry.created / .deleted cho Kế toán.
//   kiot.quy.cai-dat: ngày mở sổ (không ở tương lai), mốc tiền nhắc, số ngày nhắc (tối đa 60). Lần đầu xem sổ ⇒ ngày mở sổ = hôm nay (như open-pos).
//   Quyền theo open-pos: xem, ghi, xoá, cài đặt cùng một cổng người dùng POS ⇒ thu ngân có kiot:quy-xem + kiot:quy-ghi.
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — đủ hình get_state (cash-fund-service.php:925): tồn đầu kỳ, khoản trước kỳ (50 mới nhất), cờ trước ngày mở sổ,
//   danh mục loại; xoá không bắt buộc lý do (delete_entry:371); khoảng ngược / quá hôm nay tự kéo; mốc nhắc 0 bỏ qua, quá 60 ngày lấy 60 (save_settings:274).
// [2026-12-27 11:38 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — tiền mặt rời két theo phiếu chuyển tiền vào cột nộp, danh sách phiếu trong kỳ, lần nộp gần nhất (get_state:958, last_deposit_date:849).
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { cashBook, checkFundEntry, fundRange, fundStatus, FundRuleError, FUND_ENTRY_TYPES, fromScaled, SCALE, toScaled, type FundEntryType } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { asManual, cashDaily, chanTat, fundBranch, fundLedger, loadKhoan, openSo, today } from './nap.js';
import { cashIn, cashOut } from './chuyen-tien-nap.js';

export const CN = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional().describe('Chi nhánh của sổ; bỏ trống khi cửa hàng chỉ có một chi nhánh');
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const branchOf = async (ctx: { data: { tx: unknown }; tenant: { id: string } }, input: { chi_nhanh?: string }) =>
  (await fundBranch(ctx.data.tx as Tx, ctx.tenant.id, input.chi_nhanh)) || null;
export const rule = <R>(f: () => R): R => { try { return f(); } catch (e) { if (e instanceof FundRuleError) throw Errors.validation(e.message, { code: e.code }); throw e; } };
const sum = (xs: string[]) => fromScaled(xs.reduce((a, x) => a + toScaled(x, SCALE.money), 0n), SCALE.money);

const row = z.object({ date: z.string(), opening: z.string(), cash_sale: z.string(), manual_in: z.string(), cash_refund: z.string(), deposit: z.string(), manual_out: z.string(), closing: z.string() });
const entry = z.object({ entry_ref: z.string(), entry_code: z.string(), entry_type: z.string(), type_label: z.string(), direction: z.string(), amount: z.string(), entry_date: z.string(),
  note: z.string(), created_by: z.string(), created_at: z.string() });
const settings = z.object({ open_date: z.string(), alert_amount: z.string(), alert_days: z.number() });

export const quySoAction = defineAction({
  id: 'kiot.quy.so', title: 'Xem sổ quỹ két',
  permission: 'kiot:quy-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ chi_nhanh: CN, from: DAY.optional(), to: DAY.optional() }),
  output: z.object({ chi_nhanh: z.string(), from: z.string(), to: z.string(), today: z.string(), open_date: z.string(), balance: z.string(), opening_balance: z.string(), before_open: z.boolean(),
    status: z.object({ code: z.string(), label: z.string(), note: z.string(), tone: z.string(), days: z.number().optional() }), settings,
    entry_types: z.array(z.object({ key: z.string(), label: z.string(), direction: z.string(), hint: z.string() })),
    summary: z.object({ cash_sale_today: z.string(), cash_sale: z.string(), cash_refund: z.string(), deposit: z.string(), manual_in: z.string(), manual_out: z.string(), company_float: z.string() }),
    rows: z.array(row), entries: z.array(entry), entries_before: z.array(entry),
    vouchers: z.array(z.object({ transfer_ref: z.string(), code: z.string(), amount: z.string(), date: z.string(), confirmed: z.boolean(), note: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/quy' }, mcp: true, ai: 'read' },
  branchOf,
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, now = today();
    const cn = await fundBranch(tx, t, input.chi_nhanh);
    const { from, to } = rule(() => fundRange(input.from, input.to, now));
    const so = await openSo(tx, t, cn, ctx.actor.id);
    const khoan = (await loadKhoan(tx, t, cn)).map((k) => ({ ...k, type_label: FUND_ENTRY_TYPES[k.entry_type as FundEntryType].label }));
    const phieu = await cashOut(tx, t, cn, from < so.open_date ? from : so.open_date), autoOut = phieu.filter((p) => p.transfer_date >= so.open_date);
    const vouchers: Record<string, string> = {};
    for (const p of autoOut) vouchers[p.transfer_date] = sum([vouchers[p.transfer_date] ?? '0', p.amount]);
    const data = { openDate: so.open_date, manual: asManual(khoan), ...(await cashDaily(tx, t, cn, so.open_date)), vouchers, received: await cashIn(tx, t, cn, so.open_date) };
    const range = rule(() => cashBook({ ...data, from, to }));
    const balance = cashBook({ ...data, from: now, to: now }).closing;
    const inRange = khoan.filter((k) => k.entry_date >= from && k.entry_date <= to);
    const col = (k: 'cash_sale' | 'cash_refund' | 'deposit' | 'manual_in' | 'manual_out') => sum(range.rows.map((r) => r[k]));
    return {
      chi_nhanh: cn, from, to, today: now, open_date: so.open_date, balance, opening_balance: range.opening, before_open: from < so.open_date,
      status: fundStatus({ balance, alertAmount: so.alert_amount, alertDays: so.alert_days, today: now,
        lastDeposit: [khoan.filter((k) => k.entry_type === 'bank_deposit').at(-1)?.entry_date, autoOut[0]?.transfer_date].filter((d) => d !== undefined).sort().at(-1) ?? null }),
      settings: so,
      entry_types: Object.entries(FUND_ENTRY_TYPES).map(([key, v]) => ({ key, ...v })),
      summary: { cash_sale_today: data.sales[now] ?? '0', cash_sale: col('cash_sale'), cash_refund: col('cash_refund'), deposit: col('deposit'), manual_in: col('manual_in'),
        manual_out: col('manual_out'), company_float: sum(inRange.filter((k) => k.entry_type === 'company_float').map((k) => k.amount)) },
      rows: range.rows, entries: inRange.reverse(), entries_before: khoan.filter((k) => k.entry_date < from).reverse().slice(0, 50),
      vouchers: phieu.filter((p) => p.transfer_date >= from && p.transfer_date <= to)
        .map((p) => ({ transfer_ref: p.transfer_ref, code: p.transfer_no, amount: p.amount, date: p.transfer_date, confirmed: !!p.confirmed_at, note: p.description })),
    };
  },
});

export const quyGhiAction = defineAction({
  id: 'kiot.quy.ghi', title: 'Ghi một khoản vào sổ quỹ két',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ chi_nhanh: CN, entry_type: z.string(), amount: z.string(), entry_date: DAY.optional(), note: z.string().max(500).default('') }),
  output: entry,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/khoan', status: 201 }, mcp: false, ai: 'deny' },
  branchOf,
  evidence: { objectType: 'kiot.fund', objectId: (_i, o) => o.entry_ref },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, now = today(), date = input.entry_date ?? now;
    const cn = await fundBranch(tx, t, input.chi_nhanh);
    await chanTat(tx, t, cn);
    const amount = rule(() => checkFundEntry({ type: input.entry_type, amount: input.amount, date, today: now }));
    const ledger = await fundLedger(tx, t, cn);
    const type = input.entry_type as FundEntryType, { direction, label } = FUND_ENTRY_TYPES[type];
    const ref = `kiot.fund:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`;
    const code = await ctx.documents.nextNumber('QUY', { date: now });
    const note = input.note.trim();
    const ins = await sql<{ created_at: Date }>`INSERT INTO kiot_quy_khoan (tenant_id, entry_ref, entry_code, chi_nhanh, entry_type, direction, amount, entry_date, note, created_by)
      VALUES (${t}::bigint, ${ref}, ${code}, ${cn}, ${type}, ${direction}, ${amount}::numeric, ${date}::date, ${note}, ${ctx.actor.id}) RETURNING created_at`.execute(tx);
    const out = { entry_ref: ref, entry_code: code, entry_type: type, direction, amount, entry_date: date, note, created_by: ctx.actor.id };
    await ctx.events.emit('kiot.fund.entry.created', { ...out, chi_nhanh: cn, ledger }, { subject: ref, dedupeKey: `${ref}@created` });
    return { ...out, type_label: label, created_at: ins.rows[0]!.created_at.toISOString() };
  },
});

export const quyXoaAction = defineAction({
  id: 'kiot.quy.xoa', title: 'Xoá (mềm) một khoản ghi tay của sổ quỹ',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ entry_ref: z.string().regex(/^kiot\.fund:[0-9A-HJKMNP-TV-Z]{26}$/), reason: z.string().trim().max(500).default('') }),
  output: z.object({ entry_ref: z.string(), deleted: z.literal(true) }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/khoan/xoa' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, input) => (await sql<{ cn: string }>`SELECT chi_nhanh AS cn FROM kiot_quy_khoan
    WHERE tenant_id = ${ctx.tenant.id}::bigint AND entry_ref = ${input.entry_ref}`.execute(ctx.data.tx as unknown as Tx)).rows[0]?.cn || null,
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    const r = await sql<{ chi_nhanh: string }>`UPDATE kiot_quy_khoan SET deleted_at = now(), deleted_by = ${ctx.actor.id}, delete_reason = ${input.reason}
      WHERE tenant_id = ${t}::bigint AND entry_ref = ${input.entry_ref} AND deleted_at IS NULL RETURNING chi_nhanh`.execute(tx);
    if (!r.rows[0]) throw Errors.notFound(`bút toán ${input.entry_ref} (không tồn tại hoặc đã được xoá)`);
    await chanTat(tx, t, r.rows[0].chi_nhanh);
    const cn = r.rows[0].chi_nhanh, ledger = await fundLedger(tx, t, cn);
    await ctx.events.emit('kiot.fund.entry.deleted', { entry_ref: input.entry_ref, chi_nhanh: cn, reason: input.reason, ledger }, { subject: input.entry_ref, dedupeKey: `${input.entry_ref}@deleted` });
    return { entry_ref: input.entry_ref, deleted: true as const };
  },
});

export const quyCaiDatAction = defineAction({
  id: 'kiot.quy.cai-dat', title: 'Cài đặt sổ quỹ két (ngày mở sổ, mốc nhắc)',
  // [2026-12-27 11:12 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — open-pos quy-rest.php: mọi route sổ quỹ (kể cả cài đặt) cùng một cổng can_use ⇒ cùng quyền ghi sổ
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ chi_nhanh: CN, open_date: DAY.optional(), alert_amount: z.string().regex(/^\d{1,15}$/).optional(), alert_days: z.number().int().min(0).optional() }),
  output: settings.extend({ chi_nhanh: z.string() }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/quy/cai-dat' }, mcp: false, ai: 'deny' },
  branchOf,
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, now = today();
    const cn = await fundBranch(tx, t, input.chi_nhanh);
    if (input.open_date) rule(() => fundRange(input.open_date, undefined, now)); // ngày sai dạng lịch ⇒ lỗi
    if (input.open_date && input.open_date > now) throw Errors.validation('Ngày mở sổ không được ở tương lai.', { code: 'FUTURE_DATE' });
    await openSo(tx, t, cn, ctx.actor.id);
    const amount = /[1-9]/.test(input.alert_amount ?? '') ? input.alert_amount : null;
    await sql`UPDATE kiot_quy_so SET open_date = coalesce(${input.open_date ?? null}::date, open_date), alert_amount = coalesce(${amount}::numeric, alert_amount),
        alert_days = coalesce(${input.alert_days ? Math.min(60, input.alert_days) : null}::int, alert_days), updated_by = ${ctx.actor.id}, updated_at = now()
      WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn}`.execute(tx);
    return { chi_nhanh: cn, ...(await openSo(tx, t, cn, ctx.actor.id)) };
  },
});
