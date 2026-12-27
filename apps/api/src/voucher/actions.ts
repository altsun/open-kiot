// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [[2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — quản lý voucher: đợt phát, phát mã, nạp mã, thu hồi, tra mã và báo cáo dùng voucher. Theo open-ketoan@e387cf7f4:modules/voucher/api/actions/*.ts.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { normalizePhone } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { CAMPAIGN, campaignById, campaignIn, issueCodes, revokeCode, saveCampaign, today, type CampaignRow } from './dot-phat.js';

const BASE = '/api/v1/kiot/voucher', ID = z.string().regex(/^\d{1,18}$/), DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stats = z.object({ issued: z.number(), active: z.number(), used: z.number(), expired: z.number(), revoked: z.number(), amount: z.string() });
const campaignOut = campaignIn.extend({ id: z.string(), stats });
type Stats = { issued: number; active: number; used: number; expired: number; revoked: number; amount: string };

/** Số mã theo tình trạng và tiền đã trừ của từng đợt. Mã còn hiệu lực nhưng quá hạn tính là hết hạn. */
const STATS = (t: string) => sql`(SELECT json_build_object('issued', count(*), 'active', count(*) FILTER (WHERE v.status = 'active' AND (v.expires_on IS NULL OR v.expires_on >= ${today()}::date)), 'used', count(*) FILTER (WHERE v.status = 'used'),
    'expired', count(*) FILTER (WHERE v.status = 'active' AND v.expires_on < ${today()}::date), 'revoked', count(*) FILTER (WHERE v.status = 'revoked'),
    'amount', coalesce(sum(u.amount), 0)::text)
  FROM kiot_voucher_code v LEFT JOIN kiot_sale_voucher u ON v.status = 'used' AND u.tenant_id = v.tenant_id AND u.sale_id = v.used_sale_id AND u.code = v.code WHERE v.tenant_id = ${t}::bigint AND v.campaign_id = c.id) AS stats`;
const view = ({ stats: s, ...c }: CampaignRow & { stats: Stats }) => ({ ...c, discount_value: money(c.discount_value), max_discount: money(c.max_discount), min_order: money(c.min_order), stats: { ...s, amount: money(s.amount) } });
const readCampaign = async (tx: Tx, t: string, id: string) => {
  const r = (await sql<CampaignRow & { stats: Stats }>`SELECT ${CAMPAIGN}, ${STATS(t)} FROM kiot_voucher_campaign c WHERE c.tenant_id = ${t}::bigint AND c.id = ${id}::bigint`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đợt voucher ${id}`);
  return view(r);
};

export const voucherCampaignListAction = defineAction({
  id: 'kiot.voucher.campaign-list', title: 'Danh sách đợt voucher', permission: 'kiot:gia-sua', effect: 'read', idempotency: 'natural',
  input: z.object({ q: z.string().trim().max(100).default(''), status: z.enum(['', 'active', 'stopped']).default('') }), output: z.object({ campaigns: z.array(campaignOut) }),
  expose: { http: { method: 'GET', path: `${BASE}/dot` }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const t = ctx.tenant.id, like = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`;
    return { campaigns: (await sql<CampaignRow & { stats: Stats }>`SELECT ${CAMPAIGN}, ${STATS(t)} FROM kiot_voucher_campaign c WHERE c.tenant_id = ${t}::bigint AND (${i.status} = '' OR c.status = ${i.status})
      AND (c.code ILIKE ${like} OR c.name ILIKE ${like}) ORDER BY c.id DESC LIMIT 200`.execute(ctx.data.tx as unknown as Tx)).rows.map(view) };
  },
});

export const voucherCampaignSaveAction = defineAction({
  id: 'kiot.voucher.campaign-save', title: 'Thêm, sửa, ngừng đợt voucher', permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  /** Không gửi `id` = thêm đợt mới. */
  input: campaignIn.extend({ id: ID.optional() }), output: campaignOut,
  expose: { http: { method: 'POST', path: `${BASE}/dot` }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.voucher-campaign', objectId: (_i, o) => o.id },
  handler: async (ctx, { id, ...c }) => readCampaign(ctx.data.tx as unknown as Tx, ctx.tenant.id, await saveCampaign(ctx, id, c)),
});

export const voucherIssueAction = defineAction({
  id: 'kiot.voucher.code-issue', title: 'Phát mã voucher: theo số điện thoại, theo lô, nạp mã có sẵn', permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ id: ID,
    /** generate: sinh mã cho từng SĐT · batch: sinh lô không gắn khách · import: nạp mã đã in (SĐT để trống = ai cầm cũng dùng). */
    mode: z.enum(['generate', 'batch', 'import']), phones: z.array(z.string().max(30)).max(5000).default([]), per_phone: z.number().int().min(1).max(20).default(1),
    prefix: z.string().trim().regex(/^[A-Za-z0-9]{0,12}$/, 'Đầu mã: tối đa 12 chữ hoặc số').default(''), qty: z.number().int().min(0).max(5000).default(0),
    rows: z.array(z.object({ code: z.string().max(100), phone: z.string().max(30).default('') })).max(5000).default([]) }),
  output: z.object({ created: z.array(z.object({ code: z.string(), phone: z.string() })), skipped: z.array(z.object({ row: z.number(), code: z.string(), phone: z.string(), reason: z.string() })) }),
  expose: { http: { method: 'POST', path: `${BASE}/dot/:id/ma` }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.voucher-campaign', objectId: (i) => i.id },
  async handler(ctx, i) {
    const rows = i.mode === 'import' ? i.rows : i.mode === 'batch' ? Array.from({ length: i.qty }, () => ({ phone: '' }))
      : [...new Set(i.phones.map((p) => normalizePhone(p) || p))].flatMap((phone) => Array.from({ length: i.per_phone }, () => ({ phone })));
    if (!rows.length) throw Errors.validation('Chưa có số điện thoại, số lượng hay mã nào để phát', { code: 'VOUCHER_ISSUE_EMPTY' });
    if (rows.length > 5000) throw Errors.validation('Mỗi lần phát tối đa 5.000 mã', { code: 'VOUCHER_ISSUE_TOO_MANY' });
    return issueCodes(ctx, i.id, i.mode, rows, i.prefix.toUpperCase() || 'V');
  },
});

const codeOut = z.object({ code: z.string(), campaign_id: z.string(), campaign_name: z.string(), phone: z.string(), origin: z.string(), status: z.string(), expires_on: z.string().nullable(), issued_sale_no: z.string().nullable(), used_sale_no: z.string().nullable(), used_sale_id: z.string().nullable(), amount: z.string().nullable(), revoke_reason: z.string(), created_at: z.string() });
type CodeView = Omit<z.infer<typeof codeOut>, 'created_at'> & { created_at: Date };

export const voucherCodeListAction = defineAction({
  id: 'kiot.voucher.code-list', title: 'Tra mã voucher', permission: 'kiot:gia-sua', effect: 'read', idempotency: 'natural',
  /** `q`: mã (một phần) hoặc số điện thoại. `status` expired = còn hiệu lực nhưng quá hạn. */
  input: z.object({ campaign_id: ID.optional(), q: z.string().trim().max(64).default(''), status: z.enum(['', 'active', 'used', 'expired', 'revoked']).default(''), page: z.coerce.number().int().min(1).max(100_000).default(1) }),
  output: z.object({ total: z.number(), page: z.number(), codes: z.array(codeOut) }),
  expose: { http: { method: 'GET', path: `${BASE}/ma` }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, now = today(), like = `%${i.q.toUpperCase().replace(/[\\%_]/g, '\\$&')}%`, phone = normalizePhone(i.q);
    const status = sql`CASE WHEN v.status = 'active' AND v.expires_on < ${now}::date THEN 'expired' ELSE v.status END`;
    const where = sql`v.tenant_id = ${t}::bigint AND (${i.campaign_id ?? null}::bigint IS NULL OR v.campaign_id = ${i.campaign_id ?? null}::bigint) AND (${i.status} = '' OR ${status} = ${i.status}) AND (v.code LIKE ${like} OR (${phone} <> '' AND v.phone = ${phone}))`;
    const total = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_voucher_code v WHERE ${where}`.execute(tx)).rows[0]!.n;
    const { rows } = await sql<CodeView>`SELECT v.code, v.campaign_id::text, c.name AS campaign_name, v.phone, v.origin, ${status} AS status, to_char(v.expires_on, 'YYYY-MM-DD') AS expires_on, a.sale_no AS issued_sale_no, s.sale_no AS used_sale_no, s.doc_ref AS used_sale_id, u.amount::text, v.revoke_reason, v.created_at
      FROM kiot_voucher_code v JOIN kiot_voucher_campaign c ON c.id = v.campaign_id AND c.tenant_id = v.tenant_id LEFT JOIN kiot_sale a ON a.id = v.issued_sale_id LEFT JOIN kiot_sale s ON s.id = v.used_sale_id
      LEFT JOIN kiot_sale_voucher u ON u.tenant_id = v.tenant_id AND u.sale_id = v.used_sale_id AND u.code = v.code WHERE ${where} ORDER BY v.id DESC LIMIT 50 OFFSET ${(i.page - 1) * 50}`.execute(tx);
    return { total, page: i.page, codes: rows.map((r) => ({ ...r, amount: r.amount === null ? null : money(r.amount), created_at: r.created_at.toISOString() })) };
  },
});

export const voucherRevokeAction = defineAction({
  id: 'kiot.voucher.code-revoke', title: 'Thu hồi mã voucher chưa dùng', permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ code: z.string().trim().min(3).max(64), reason: z.string().trim().min(3, 'Ghi lý do thu hồi').max(500) }), output: z.object({ code: z.string(), status: z.string() }),
  expose: { http: { method: 'POST', path: `${BASE}/ma/thu-hoi` }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.voucher', objectId: (_i, o) => o.code },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, code = i.code.toUpperCase();
    const v = (await sql<{ id: string; status: string }>`SELECT id::text, status FROM kiot_voucher_code WHERE tenant_id = ${t}::bigint AND code = ${code} FOR UPDATE`.execute(tx)).rows[0];
    if (!v) throw Errors.notFound(`voucher ${code}`);
    if (!(await revokeCode(tx, t, v.id, i.reason, ctx.actor.id))) throw Errors.conflict(v.status === 'used' ? `Voucher ${code} đã dùng, không thu hồi được` : `Voucher ${code} đã thu hồi rồi`, { code: v.status === 'used' ? 'VOUCHER_USED' : 'VOUCHER_REVOKED' });
    return { code, status: 'revoked' };
  },
});

export const voucherReportAction = defineAction({
  id: 'kiot.voucher.report', title: 'Báo cáo dùng voucher theo đợt và cửa hàng', permission: 'kiot:gia-sua', effect: 'read', idempotency: 'natural',
  input: z.object({ campaign_id: ID, from: DAY.optional(), to: DAY.optional() }),
  output: z.object({ campaign: campaignOut, branches: z.array(z.object({ branch: z.string(), uses: z.number(), amount: z.string(), sales: z.string() })), total: z.object({ uses: z.number(), amount: z.string() }) }),
  expose: { http: { method: 'GET', path: `${BASE}/bao-cao` }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    await campaignById(tx, t, i.campaign_id);
    const rows = (await sql<{ branch: string; uses: number; amount: string; sales: string }>`SELECT q.chi_nhanh AS branch, count(*)::int AS uses, sum(u.amount)::text AS amount, (SELECT sum(x.total)::text FROM kiot_sale x WHERE x.id = ANY(array_agg(s.id))) AS sales
      FROM kiot_sale_voucher u JOIN kiot_sale s ON s.id = u.sale_id AND s.tenant_id = u.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE u.tenant_id = ${t}::bigint AND u.campaign_id = ${i.campaign_id}::bigint AND s.sale_status <> 'voided' AND (${i.from ?? null}::date IS NULL OR s.business_date >= ${i.from ?? null}::date) AND (${i.to ?? null}::date IS NULL OR s.business_date <= ${i.to ?? null}::date)
     GROUP BY q.chi_nhanh ORDER BY q.chi_nhanh`.execute(tx)).rows.map((r) => ({ ...r, amount: money(r.amount), sales: money(r.sales) }));
    return { campaign: await readCampaign(tx, t, i.campaign_id), branches: rows, total: { uses: rows.reduce((n, r) => n + r.uses, 0), amount: rows.reduce((n, r) => n + BigInt(r.amount), 0n).toString() } };
  },
});
