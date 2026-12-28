// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:58 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — xem chênh lệch, ghi giải trình, cân hàng để mở bán; nạp bản đối chiếu và công tắc chặn bán.
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { recordCount } from '../ban-hang/kiem-ke.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { khoLedger } from '../chuyen-kho/nap.js';
import { vnTime } from '../khung-gio/luat.js';
import { banMoi, cong, danhGia, DEN, ghiXong, trongGio, TU } from './luat.js';

const PATH = '/api/v1/kiot/lech-ton', QUAY = z.string().regex(/^[A-Z0-9_.-]{1,20}$/), ITEM = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), CODE = z.string().trim().regex(/^[A-Z0-9_.-]{1,20}$/, 'Mã gồm chữ hoa, số, gạch');
const line = z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), expected: z.string(), on_hand: z.string(), diff: z.string().describe('tồn Kiot − số đối chiếu'), note: z.string() });
const state = z.object({ blocked: z.boolean(), reason: z.enum(['off', 'no_snapshot', 'settled', 'not_in_snapshot', 'matched', 'diff']), in_hours: z.boolean(), hours: z.object({ from: z.string(), to: z.string() }), kho: z.string(), branch: z.string(),
  snapshot: z.object({ id: z.string(), source: z.string(), taken_at: z.string() }).nullable(), general_note: z.string(), lines: z.array(line) });
const atCounter = { branchOf: (ctx: ActionContext, i: { quay: string }) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay) };
const vao = async (ctx: ActionContext, code: string) => {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, quay = await loadQuay(tx, t, code);
  await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
  return { tx, t, quay };
};
const chung = async (tx: Tx, id: string, kho: string) => (await sql<{ note: string }>`SELECT note FROM kiot_doi_chieu_ton_ghi_chu WHERE doi_chieu_id = ${id}::bigint AND kho = ${kho} AND item_id = ''`.execute(tx)).rows[0]?.note ?? '';

export const stockDiffStateAction = defineAction({
  id: 'kiot.stock-diff.state', title: 'Chênh lệch tồn của quầy so với bản đối chiếu', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY }), output: state, expose: { http: { method: 'GET', path: PATH }, mcp: true, ai: 'read' }, ...atCounter,
  async handler(ctx, i) {
    const { tx, t, quay } = await vao(ctx, i.quay), c = await cong(tx, t), d = await danhGia(tx, t, quay, c), in_hours = trongGio(c, vnTime(new Date()));
    return { blocked: d.reason === 'diff' && in_hours, reason: d.reason, in_hours, hours: { from: TU, to: DEN }, kho: quay.kho, branch: quay.chiNhanh, lines: d.lines,
      snapshot: d.ban ? { id: d.ban.id, source: d.ban.nguon, taken_at: d.ban.chot_luc.toISOString() } : null, general_note: d.ban ? await chung(tx, d.ban.id, quay.kho) : '' };
  },
});

const GHI = { effect: 'write' as const, idempotency: 'required' as const, sideEffects: ['documents' as const] }, web = (method: 'POST' | 'PUT', path: string) => ({ http: { method, path: `${PATH}${path}` }, mcp: false, ai: 'deny' as const });
/** Màn đang mở ở bản cũ mà vừa có bản mới: không ghi nhầm sang bản mới. */
const dungBan = (co: string | undefined, id: string) => { if (co !== id) throw Errors.conflict('Vừa có bản đối chiếu mới: tải lại rồi làm tiếp', { code: 'STOCK_DIFF_STALE' }); };

export const stockDiffNoteAction = defineAction({
  id: 'kiot.stock-diff.note', title: 'Lưu giải trình chênh lệch tồn đang gõ', permission: 'kiot:ban-hang-lap', ...GHI,
  input: z.object({ quay: QUAY, snapshot_id: z.string().regex(/^\d{1,18}$/), item_id: ITEM.or(z.literal('')).describe('trống = giải trình chung'), note: z.string().trim().max(1000) }), output: z.object({ item_id: z.string(), note: z.string() }),
  expose: web('PUT', '/giai-trinh'), evidence: { objectType: 'kiot.stock-diff', objectId: (i) => i.snapshot_id }, ...atCounter,
  async handler(ctx, i) {
    const { tx, t, quay } = await vao(ctx, i.quay);
    dungBan((await banMoi(tx, t))?.id, i.snapshot_id);
    if (i.note === '') await sql`DELETE FROM kiot_doi_chieu_ton_ghi_chu WHERE doi_chieu_id = ${i.snapshot_id}::bigint AND kho = ${quay.kho} AND item_id = ${i.item_id}`.execute(tx);
    else await sql`INSERT INTO kiot_doi_chieu_ton_ghi_chu (tenant_id, doi_chieu_id, kho, item_id, note, updated_by) VALUES (${t}::bigint, ${i.snapshot_id}::bigint, ${quay.kho}, ${i.item_id}, ${i.note}, ${ctx.actor.id})
      ON CONFLICT (doi_chieu_id, kho, item_id) DO UPDATE SET note = excluded.note, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    return { item_id: i.item_id, note: i.note };
  },
});

export const stockDiffSettleAction = defineAction({
  id: 'kiot.stock-diff.settle', title: 'Cân hàng theo bản đối chiếu rồi mở bán', permission: 'kiot:ban-hang-lap', ...GHI,
  input: z.object({ quay: QUAY, snapshot_id: z.string().regex(/^\d{1,18}$/) }), output: z.object({ count_id: z.string().describe('trống = tồn đã khớp, không phải cân'), line_count: z.number() }),
  expose: web('POST', '/can-hang'), evidence: { objectType: 'kiot.stock-diff', objectId: (i) => i.snapshot_id }, ...atCounter,
  async handler(ctx, i) {
    const { tx, t, quay } = await vao(ctx, i.quay), d = await danhGia(tx, t, quay, await cong(tx, t), true); // khoá bản đối chiếu: hai người bấm cùng lúc chỉ cân một lần
    if (d.reason === 'off') throw Errors.conflict('Chi nhánh không bật chặn bán khi lệch tồn', { code: 'STOCK_DIFF_OFF' });
    dungBan(d.ban?.id, i.snapshot_id);
    if (d.reason === 'matched') await ghiXong(ctx, d.ban!, quay.kho, null);
    if (d.reason !== 'diff') return { count_id: '', line_count: 0 };
    await khoLedger(tx, t, [{ branch: quay.chiNhanh, kho: quay.kho }]); // Open POS còn ghi tồn thì Kiot không được cân
    const count_id = `kiot.kiem-ke:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`, note = await chung(tx, d.ban!.id, quay.kho);
    const res = await recordCount(tx, t, quay.kho, count_id, ctx.actor.id, d.lines.map((l) => ({ itemId: l.item_id, counted: l.expected })));
    await ghiXong(ctx, d.ban!, quay.kho, { count_id, note, lines: d.lines });
    await ctx.events.emit('kiot.stock.counted', { count_id, kho: quay.kho, changed: res.filter((r) => r.reason !== 'none').length }, { subject: count_id, dedupeKey: count_id });
    return { count_id, line_count: d.lines.length };
  },
});

const SO = z.string().regex(/^-?\d{1,14}(\.\d{1,4})?$/, 'Số lượng tối đa 4 số lẻ, theo ĐVT nhỏ nhất');
export const stockDiffUploadAction = defineAction({
  id: 'kiot.stock-diff.upload', title: 'Nạp bản đối chiếu tồn', permission: 'kiot:cau-hinh-sua', ...GHI, expose: web('POST', '/ban-doi-chieu'),
  input: z.object({ source: z.string().trim().min(1).max(200), taken_at: z.string().datetime({ offset: true }), lines: z.array(z.object({ kho: CODE, sku: z.string().trim().min(1).max(64), qty: SO })).min(1).max(20000) }),
  output: z.object({ snapshot_id: z.string(), line_count: z.number(), khos: z.array(z.string()), unknown: z.array(z.string()).describe('mã hàng không có ở Kiot, đã bỏ qua') }), evidence: { objectType: 'kiot.stock-diff', objectId: (_i, o) => o.snapshot_id },
  async handler(ctx, i) {
    if (ctx.branchScope) throw Errors.forbidden('Bản đối chiếu gồm mọi kho: chỉ người không bị giới hạn chi nhánh nạp được');
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, seen = new Set<string>();
    for (const l of i.lines) { const k = `${l.kho}|${l.sku.toUpperCase()}`; if (seen.has(k)) throw Errors.validation(`Mã ${l.sku} khai hai lần ở kho ${l.kho}`, { code: 'LINE_DUPLICATE' }); seen.add(k); }
    const skus = [...new Set(i.lines.map((l) => l.sku.toUpperCase()))], known = new Map((await sql<{ id: string; k: string }>`SELECT id, upper(code) AS k FROM cc_items WHERE tenant_id = ${t}::bigint AND status <> 'retired' AND upper(code) = ANY(${skus}::text[])`.execute(tx)).rows.map((r) => [r.k, r.id]));
    const lines = i.lines.filter((l) => known.has(l.sku.toUpperCase())), unknown = [...new Set(i.lines.filter((l) => !known.has(l.sku.toUpperCase())).map((l) => l.sku))];
    if (!lines.length) throw Errors.validation('Không mã hàng nào trong bản đối chiếu có ở Kiot', { code: 'ITEM_UNKNOWN', items: unknown.slice(0, 20) });
    const id = (await sql<{ id: string }>`INSERT INTO kiot_doi_chieu_ton (tenant_id, nguon, chot_luc, created_by, created_by_name) VALUES (${t}::bigint, ${i.source}, ${i.taken_at}::timestamptz, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)}) RETURNING id::text`.execute(tx)).rows[0]!.id;
    await sql`INSERT INTO kiot_doi_chieu_ton_dong (tenant_id, doi_chieu_id, kho, item_id, qty) SELECT ${t}::bigint, ${id}::bigint, k, i, q FROM unnest(${lines.map((l) => l.kho)}::text[], ${lines.map((l) => known.get(l.sku.toUpperCase())!)}::text[], ${lines.map((l) => l.qty)}::numeric[]) AS u(k, i, q)`.execute(tx);
    return { snapshot_id: id, line_count: lines.length, khos: [...new Set(lines.map((l) => l.kho))].sort(), unknown };
  },
});

const gate = z.object({ enabled: z.boolean(), scope: z.enum(['all', 'selected']).describe('all = mọi chi nhánh trừ các chi nhánh nêu tên; selected = chỉ các chi nhánh nêu tên'), branches: z.array(z.string()), all_day: z.boolean().describe('bỏ khung 06:30–20:00'), by: z.string(), changed_at: z.string().nullable() });
export const stockDiffRuleGetAction = defineAction({
  id: 'kiot.stock-diff-rule.get', title: 'Xem công tắc chặn bán khi lệch tồn', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: gate, expose: { http: { method: 'GET', path: '/api/v1/kiot/cai-dat/lech-ton' }, mcp: false, ai: 'read' }, handler: (ctx) => cong(ctx.data.tx as unknown as Tx, ctx.tenant.id),
});
export const stockDiffRuleSetAction = defineAction({
  id: 'kiot.stock-diff-rule.set', title: 'Bật, tắt chặn bán khi lệch tồn', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ enabled: z.boolean(), scope: z.enum(['all', 'selected']).default('all'), branches: z.array(CODE).max(500).default([]), all_day: z.boolean().default(false) }), output: gate,
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/cai-dat/lech-ton' }, mcp: false, ai: 'deny' }, evidence: { objectType: 'kiot.stock-diff-rule', objectId: () => 'tenant' },
  async handler(ctx, i) {
    if (ctx.branchScope) throw Errors.forbidden('Công tắc áp cho mọi chi nhánh: chỉ người không bị giới hạn chi nhánh đổi được');
    const tx = ctx.data.tx as unknown as Tx;
    await sql`INSERT INTO kiot_chan_ban_lech_ton (tenant_id, bat, pham_vi, chi_nhanh, moi_gio, updated_by, updated_by_name) VALUES (${ctx.tenant.id}::bigint, ${i.enabled}, ${i.scope}, ${[...new Set(i.branches)].sort()}::text[], ${i.all_day}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
      ON CONFLICT (tenant_id) DO UPDATE SET bat = excluded.bat, pham_vi = excluded.pham_vi, chi_nhanh = excluded.chi_nhanh, moi_gio = excluded.moi_gio, updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now()`.execute(tx);
    return cong(tx, ctx.tenant.id);
  },
});
