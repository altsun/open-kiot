// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két theo chi nhánh (open-pos /cash-fund: GET state, POST entry, DELETE entry, POST settings).
//   kiot.quy.so: số dư hiện tại, tình trạng quỹ, sổ theo ngày, tổng kỳ, khoản ghi tay trong kỳ. Mặc định 30 ngày tới hôm nay.
//   kiot.quy.ghi / kiot.quy.xoa: khoản ghi tay (chỉ thêm, xoá mềm một lần) — phát sự kiện kiot.fund.entry.created / .deleted cho Kế toán.
//   kiot.quy.cai-dat: ngày mở sổ (không ở tương lai), mốc tiền nhắc, số ngày nhắc (1–60). Lần đầu xem sổ ⇒ ngày mở sổ = hôm nay (như open-pos).
//   Quyền theo open-pos: xem, ghi, xoá, cài đặt cùng một cổng người dùng POS ⇒ thu ngân có kiot:quy-xem + kiot:quy-ghi.
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { cashBook, checkFundEntry, fundStatus, FundRuleError, FUND_ENTRY_TYPES, type FundEntryType } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { asManual, cashDaily, loadKhoan, loadSo, today } from './nap.js';

const CN = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).default('');
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const branch = (cn: string) => cn || null;
const rule = <R>(f: () => R): R => { try { return f(); } catch (e) { if (e instanceof FundRuleError) throw Errors.validation(e.message, { code: e.code }); throw e; } };
const shift = (d: string, n: number) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86_400_000).toISOString().slice(0, 10);

const row = z.object({ date: z.string(), opening: z.string(), cash_sale: z.string(), manual_in: z.string(), cash_refund: z.string(), deposit: z.string(), manual_out: z.string(), closing: z.string() });
const entry = z.object({ entry_ref: z.string(), entry_type: z.string(), direction: z.string(), amount: z.string(), entry_date: z.string(), note: z.string(), created_by: z.string() });

export const quySoAction = defineAction({
  id: 'kiot.quy.so', title: 'Xem sổ quỹ két',
  permission: 'kiot:quy-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ chi_nhanh: CN, from: DAY.optional(), to: DAY.optional() }),
  output: z.object({ chi_nhanh: z.string(), from: z.string(), to: z.string(), today: z.string(), open_date: z.string().nullable(), balance: z.string(),
    status: z.object({ code: z.string(), days: z.number().optional() }), settings: z.object({ alert_amount: z.string(), alert_days: z.number() }),
    summary: z.object({ cash_sale_today: z.string(), cash_sale: z.string(), cash_refund: z.string(), deposit: z.string(), manual_in: z.string(), manual_out: z.string(), company_float: z.string() }),
    rows: z.array(row), entries: z.array(entry) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/quy' }, mcp: true, ai: 'read' },
  branchOf: async (_ctx, input) => branch(input.chi_nhanh),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = input.chi_nhanh, now = today();
    const to = !input.to || input.to > now ? now : input.to;
    const from = input.from ?? shift(to, -29);
    // [2026-12-27 11:12 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — như open-pos get_open_date (cash-fund-service.php:232): lần đầu xem sổ thì chốt ngày mở sổ = hôm nay
    await sql`INSERT INTO kiot_quy_so (tenant_id, chi_nhanh, open_date, updated_by) VALUES (${t}::bigint, ${cn}, ${now}::date, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET open_date = coalesce(kiot_quy_so.open_date, EXCLUDED.open_date)`.execute(tx);
    const so = await loadSo(tx, t, cn);
    const khoan = await loadKhoan(tx, t, cn, now);
    const autoFrom = so.open_date ?? now;
    const cash = await cashDaily(tx, t, cn, autoFrom, now);
    const book = (f: string, e: string) => rule(() => cashBook({ from: f, to: e, openDate: so.open_date, manual: asManual(khoan.filter((k) => k.entry_date <= e)), ...cash }));
    const range = book(from, to);
    const balance = book(now, now).closing;
    const dep = khoan.filter((k) => k.entry_type === 'bank_deposit').map((k) => k.entry_date).sort().pop() ?? null;
    const inRange = khoan.filter((k) => k.entry_date >= from && k.entry_date <= to);
    const sum = (xs: string[]) => xs.reduce((a, x) => a + BigInt(x), 0n).toString();
    return {
      chi_nhanh: cn, from, to, today: now, open_date: so.open_date, balance,
      status: fundStatus({ balance, alertAmount: so.alert_amount, alertDays: so.alert_days, lastDeposit: dep, today: now }),
      settings: { alert_amount: so.alert_amount, alert_days: so.alert_days },
      summary: { cash_sale_today: so.open_date && so.open_date <= now ? (cash.sales[now] ?? '0') : '0',
        cash_sale: sum(range.rows.map((r) => r.cash_sale)), cash_refund: sum(range.rows.map((r) => r.cash_refund)), deposit: sum(range.rows.map((r) => r.deposit)),
        manual_in: sum(range.rows.map((r) => r.manual_in)), manual_out: sum(range.rows.map((r) => r.manual_out)),
        company_float: sum(inRange.filter((k) => k.entry_type === 'company_float').map((k) => k.amount)) },
      rows: range.rows, entries: inRange.reverse(),
    };
  },
});

export const quyGhiAction = defineAction({
  id: 'kiot.quy.ghi', title: 'Ghi một khoản vào sổ quỹ két',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ chi_nhanh: CN, entry_type: z.string(), amount: z.string(), entry_date: DAY.optional(), note: z.string().max(500).default('') }),
  output: entry,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/khoan', status: 201 }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, input) => branch(input.chi_nhanh),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, now = today(), date = input.entry_date ?? now;
    const amount = rule(() => checkFundEntry({ type: input.entry_type, amount: input.amount, date, today: now }));
    const type = input.entry_type as FundEntryType, direction = FUND_ENTRY_TYPES[type].direction;
    const ref = `kiot.fund:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`;
    await sql`INSERT INTO kiot_quy_khoan (tenant_id, entry_ref, chi_nhanh, entry_type, direction, amount, entry_date, note, created_by)
      VALUES (${ctx.tenant.id}::bigint, ${ref}, ${input.chi_nhanh}, ${type}, ${direction}, ${amount}::numeric, ${date}::date, ${input.note.trim()}, ${ctx.actor.id})`.execute(tx);
    const out = { entry_ref: ref, entry_type: type, direction, amount, entry_date: date, note: input.note.trim(), created_by: ctx.actor.id };
    await ctx.events.emit('kiot.fund.entry.created', { ...out, chi_nhanh: input.chi_nhanh }, { subject: ref, dedupeKey: `${ref}@created` });
    return out;
  },
});

export const quyXoaAction = defineAction({
  id: 'kiot.quy.xoa', title: 'Xoá (mềm) một khoản ghi tay của sổ quỹ',
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ entry_ref: z.string().regex(/^kiot\.fund:[0-9A-HJKMNP-TV-Z]{26}$/), reason: z.string().trim().min(3).max(500) }),
  output: z.object({ entry_ref: z.string(), deleted: z.literal(true) }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/quy/khoan/xoa' }, mcp: false, ai: 'deny' },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const t = ctx.tenant.id;
    const cur = await sql<{ chi_nhanh: string }>`SELECT chi_nhanh FROM kiot_quy_khoan WHERE tenant_id = ${t}::bigint AND entry_ref = ${input.entry_ref} AND deleted_at IS NULL FOR UPDATE`.execute(tx);
    const cn = cur.rows[0]?.chi_nhanh;
    if (cn === undefined) throw Errors.notFound(`khoản sổ quỹ ${input.entry_ref} (hoặc đã xoá)`);
    // chi nhánh của khoản đọc từ bản ghi đã lưu, không từ input (không khai branchOf được)
    if (cn && ctx.branchScope && !ctx.branchScope.includes(cn)) throw Errors.forbidden(`Khoản thuộc chi nhánh ${cn} ngoài phạm vi của bạn (BRANCH_OUT_OF_SCOPE)`);
    await sql`UPDATE kiot_quy_khoan SET deleted_at = now(), deleted_by = ${ctx.actor.id}, delete_reason = ${input.reason}
      WHERE tenant_id = ${t}::bigint AND entry_ref = ${input.entry_ref}`.execute(tx);
    await ctx.events.emit('kiot.fund.entry.deleted', { entry_ref: input.entry_ref, chi_nhanh: cn, reason: input.reason }, { subject: input.entry_ref, dedupeKey: `${input.entry_ref}@deleted` });
    return { entry_ref: input.entry_ref, deleted: true as const };
  },
});

export const quyCaiDatAction = defineAction({
  id: 'kiot.quy.cai-dat', title: 'Cài đặt sổ quỹ két (ngày mở sổ, mốc nhắc)',
  // [2026-12-27 11:12 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — open-pos quy-rest.php: mọi route sổ quỹ (kể cả cài đặt) cùng một cổng can_use ⇒ cùng quyền ghi sổ
  permission: 'kiot:quy-ghi', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ chi_nhanh: CN, open_date: DAY.optional(), alert_amount: z.string().regex(/^[1-9]\d{0,14}$/).optional(), alert_days: z.number().int().min(1).max(60).optional() }),
  output: z.object({ chi_nhanh: z.string(), open_date: z.string().nullable(), alert_amount: z.string(), alert_days: z.number() }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/quy/cai-dat' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, input) => branch(input.chi_nhanh),
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    if (input.open_date && input.open_date > today()) throw Errors.validation('Ngày mở sổ không được ở tương lai', { code: 'FUTURE_DATE' });
    const cur = await loadSo(tx, t, input.chi_nhanh);
    const next = { open_date: input.open_date ?? cur.open_date, alert_amount: input.alert_amount ?? cur.alert_amount, alert_days: input.alert_days ?? cur.alert_days };
    await sql`INSERT INTO kiot_quy_so (tenant_id, chi_nhanh, open_date, alert_amount, alert_days, updated_by)
      VALUES (${t}::bigint, ${input.chi_nhanh}, ${next.open_date}::date, ${next.alert_amount}::numeric, ${next.alert_days}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET open_date = EXCLUDED.open_date, alert_amount = EXCLUDED.alert_amount, alert_days = EXCLUDED.alert_days,
        updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(tx);
    return { chi_nhanh: input.chi_nhanh, ...next };
  },
});
