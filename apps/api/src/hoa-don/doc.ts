// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:19 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — danh sách trạng thái gửi hoá đơn theo ngày (kể cả đơn chưa gửi), nhật ký của một đơn, công tắc nơi phát hành.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { setSetting } from '@bizcity/platform/core/settings';
import { EINVOICE_ISSUER_KEY } from '../ban-hang/cai-dat.js';
import { hasZ } from '../ban-hang/bill-z.js';
import { money, saleBranch } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { booksOf } from '../khoa-so/actions.js';
import { STATES } from './actions.js';
import { issuerOf } from './xem-truoc.js';
import { noLike } from '../ban-hang/so-phieu.js';

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Nhóm của dải tổng: đã xong, chưa gửi (gồm đang xử lý, chờ Kế toán), lỗi, không cần gửi. */
/** waiting = điều chỉnh đang chờ hoá đơn gốc. */
const LIST_STATES = [...STATES, 'waiting'] as const;
const GROUPS = ['sent', 'pending', 'failed', 'skipped'] as const;
const GROUP = sql`CASE WHEN x.state = 'done' THEN 'sent' WHEN x.state IN ('issue_error', 'cqt_error') THEN 'failed' WHEN x.state = 'skipped' OR (x.state = 'none' AND x.all_z) THEN 'skipped' ELSE 'pending' END`;
/** Người xem danh sách; `job`: việc nền đếm cả cửa hàng, không đứng ở quầy nào. */
type Viewer = Pick<ActionContext, 'branchScope'> & { tenant: { id: string }; actor: { id: string }; job?: true };
export const atMine = (ctx: Viewer) => ctx.job ? sql`true` : sql`(${ctx.branchScope === null} OR q.chi_nhanh = '' OR q.chi_nhanh = ANY(${[...(ctx.branchScope ?? [])]}::text[]))
     AND (NOT EXISTS (SELECT 1 FROM kiot_quay_nguoi n WHERE n.tenant_id = q.tenant_id AND n.quay = q.code AND n.archived_at IS NULL)
          OR EXISTS (SELECT 1 FROM kiot_quay_nguoi n WHERE n.tenant_id = q.tenant_id AND n.quay = q.code AND n.archived_at IS NULL AND n.nguoi = ${ctx.actor.id}))`;
/** Đơn hoàn tất, và phiếu trả của đơn đã lập hoá đơn ở Kiot mà có tiền phải giảm; ở quầy người gọi được đứng, trong phạm vi chi nhánh. */
// [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT — tìm theo mã bill Z ra đơn bán gốc (thaoTac.ts:30 billPromoNote)
const rowsOf = (ctx: Viewer, i: { from: string; to: string; q: string }) => {
  const p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`;
  return sql`SELECT kiot_sale.id, 'sale' AS kind, '' AS return_no, kiot_sale.doc_ref AS sale_id, kiot_sale.sale_no, kiot_sale.created_at, kiot_sale.total::text, kiot_sale.partner_name, kiot_sale.partner_phone, q.code AS quay, q.chi_nhanh AS branch, coalesce(e.state, 'none') AS state, coalesce(e.invoice_no, '') AS invoice_no,
      to_char(e.invoice_date, 'YYYY-MM-DD') AS invoice_date, coalesce(e.code, '') AS code, coalesce(e.message, '') AS message, coalesce(e.buyer, '{}'::jsonb) AS buyer, ${hasZ} AS has_z, CASE WHEN ${hasZ} THEN kiot_sale.sale_no || 'Z' ELSE '' END AS z_code,
      NOT EXISTS (SELECT 1 FROM kiot_sale_line l WHERE l.tenant_id = kiot_sale.tenant_id AND l.sale_id = kiot_sale.id AND l.send_tax
        AND NOT EXISTS (SELECT 1 FROM kiot_sale_chuyen_z z WHERE z.tenant_id = l.tenant_id AND z.sale_id = l.sale_id AND z.line_key = l.line_key)) AS all_z,
      EXISTS (SELECT 1 FROM kiot_sale_line l JOIN kiot_hang_duoi_24 u ON u.tenant_id = l.tenant_id AND u.sku = l.sku WHERE l.tenant_id = kiot_sale.tenant_id AND l.sale_id = kiot_sale.id AND NOT l.is_gift) AS under24
    FROM kiot_sale JOIN kiot_quay q ON q.id = kiot_sale.quay_id AND q.tenant_id = kiot_sale.tenant_id LEFT JOIN kiot_einvoice e ON e.tenant_id = kiot_sale.tenant_id AND e.sale_id = kiot_sale.id AND e.return_id IS NULL
   WHERE kiot_sale.tenant_id = ${ctx.tenant.id}::bigint AND kiot_sale.business_date BETWEEN ${i.from}::date AND ${i.to}::date AND kiot_sale.sale_status NOT IN ('awaiting_payment', 'voided')
     AND ${atMine(ctx)} AND (${i.q} = '' OR ${noLike('kiot_sale', p)} OR (${hasZ} AND kiot_sale.sale_no || 'Z' ILIKE ${p}) OR kiot_sale.partner_name ILIKE ${p} OR e.invoice_no ILIKE ${p})
  UNION ALL
  SELECT r.id, 'adjustment', r.return_no, s.doc_ref, s.sale_no, r.created_at, coalesce(e.gross, r.total)::text, s.partner_name, s.partner_phone, q.code, q.chi_nhanh, coalesce(e.state, CASE WHEN o.state = 'done' THEN 'none' ELSE 'waiting' END), coalesce(e.invoice_no, ''),
      to_char(e.invoice_date, 'YYYY-MM-DD'), coalesce(e.code, ''), coalesce(e.message, ''), o.buyer, false, '', false, NULL::boolean
    FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id AND s.tenant_id = r.tenant_id JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id
    JOIN kiot_einvoice o ON o.tenant_id = r.tenant_id AND o.sale_id = r.sale_id AND o.return_id IS NULL LEFT JOIN kiot_einvoice e ON e.tenant_id = r.tenant_id AND e.return_id = r.id
   WHERE r.tenant_id = ${ctx.tenant.id}::bigint AND r.business_date BETWEEN ${i.from}::date AND ${i.to}::date AND ${atMine(ctx)}
     AND (e.id IS NOT NULL OR ((o.invoice_no <> '' OR o.state = 'queued') AND EXISTS (SELECT 1 FROM kiot_return_line x JOIN jsonb_array_elements(o.lines) j ON j->>'line_key' = x.line_key WHERE x.tenant_id = r.tenant_id AND x.return_id = r.id AND x.gross > 0)))
     AND (${i.q} = '' OR r.return_no ILIKE ${p} OR ${noLike('s', p)} OR s.partner_name ILIKE ${p} OR e.invoice_no ILIKE ${p})`;
};
interface Row { kind: 'sale' | 'adjustment'; return_no: string; sale_id: string; sale_no: string; created_at: Date; total: string; partner_name: string; partner_phone: string; quay: string; state: (typeof LIST_STATES)[number]; invoice_no: string; invoice_date: string | null; code: string; message: string; buyer: { name?: string; tax_code?: string }; has_z: boolean; z_code: string; all_z: boolean; under24: boolean | null; group: (typeof GROUPS)[number] }

export interface Unfinished { branch: string; failed: number; pending: number }
/** Chứng từ của một ngày, lập trước `before`, chưa có hoá đơn; đếm cùng luật với danh sách gửi thuế. */
export const unfinishedOf = async (tx: Tx, tenantId: string, day: string, before: Date): Promise<Unfinished[]> => (await sql<Unfinished>`
  SELECT branch, count(*) FILTER (WHERE g = 'failed')::int AS failed, count(*) FILTER (WHERE g = 'pending')::int AS pending
    FROM (SELECT x.branch, ${GROUP} AS g FROM (${rowsOf({ tenant: { id: tenantId }, actor: { id: '' }, branchScope: null, job: true }, { from: day, to: day, q: '' })}) x WHERE x.created_at <= ${before}) y
   WHERE g IN ('failed', 'pending') GROUP BY branch ORDER BY branch`.execute(tx)).rows;

export const einvoiceListAction = defineAction({
  id: 'kiot.einvoice.list', title: 'Danh sách gửi hoá đơn điện tử',
  permission: 'kiot:hoa-don-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ from: DAY, to: DAY, group: z.enum(GROUPS).optional(), kind: z.enum(['sale', 'adjustment']).optional(), /** Theo hàng bán dưới 24 tháng; hoá đơn điều chỉnh không có nhóm tuổi. */ age: z.enum(['under24', 'over24']).optional(), q: z.string().trim().max(100).default('') }),
  output: z.object({ issuer: z.enum(['none', 'kiot', 'accounting']), /** Chi nhánh đang khoá sổ. */ books: z.array(z.object({ branch: z.string(), label: z.string() })), counts: z.object({ sent: z.number(), pending: z.number(), failed: z.number(), skipped: z.number() }),
    items: z.array(z.object({ kind: z.enum(['sale', 'adjustment']), /** Phiếu trả của hoá đơn điều chỉnh. */ return_no: z.string(), sale_id: z.string(), sale_no: z.string(), created_at: z.string(), total: z.string(), quay: z.string(), partner_name: z.string(), partner_phone: z.string(), buyer_name: z.string(), buyer_tax_code: z.string(),
      state: z.enum(LIST_STATES), group: z.enum(GROUPS), invoice_no: z.string(), invoice_date: z.string().nullable(), code: z.string(), message: z.string(), has_z: z.boolean(), /** Mã bill tách hàng không gửi thuế. */ z_code: z.string(), all_z: z.boolean(), /** Có hàng bán dưới 24 tháng; null = hoá đơn điều chỉnh. */ under24: z.boolean().nullable() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/hoa-don' }, mcp: true, ai: 'read' },
  async handler(ctx, i) {
    if (i.from > i.to) throw Errors.validation('Ngày bắt đầu sau ngày kết thúc', { code: 'RANGE_INVALID' });
    const tx = ctx.data.tx as unknown as Tx, base = sql`SELECT * FROM (${rowsOf(ctx, i)}) y WHERE (${i.kind ?? null}::text IS NULL OR y.kind = ${i.kind ?? null}) AND (${i.age ?? null}::text IS NULL OR y.under24 = ${i.age === 'under24'})`;
    const counts = { sent: 0, pending: 0, failed: 0, skipped: 0 };
    for (const c of (await sql<{ g: keyof typeof counts; n: number }>`SELECT ${GROUP} AS g, count(*)::int AS n FROM (${base}) x GROUP BY 1`.execute(tx)).rows) counts[c.g] = c.n;
    const rows = (await sql<Row>`SELECT x.*, ${GROUP} AS "group" FROM (${base}) x WHERE (${i.group ?? null}::text IS NULL OR ${GROUP} = ${i.group ?? null}) ORDER BY x.created_at DESC, x.kind, x.id DESC LIMIT 2000`.execute(tx)).rows;
    return { issuer: await issuerOf(tx, ctx.tenant.id), books: (await booksOf(ctx)).filter((b) => b.at).map(({ branch, label }) => ({ branch, label })), counts, items: rows.map((r) => ({ kind: r.kind, return_no: r.return_no, sale_id: r.sale_id, sale_no: r.sale_no, created_at: r.created_at.toISOString(), total: money(r.total), quay: r.quay, partner_name: r.partner_name, partner_phone: r.partner_phone,
      buyer_name: r.buyer.name ?? '', buyer_tax_code: r.buyer.tax_code ?? '', state: r.state, group: r.group, invoice_no: r.invoice_no, invoice_date: r.invoice_date, code: r.code, message: r.message, has_z: r.has_z, z_code: r.z_code, all_z: r.all_z, under24: r.under24 })) };
  },
});

export const einvoiceLogAction = defineAction({
  id: 'kiot.einvoice.log', title: 'Nhật ký gửi hoá đơn của đơn bán',
  permission: 'kiot:hoa-don-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sale_id: z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/), /** Có thì là nhật ký hoá đơn điều chỉnh của phiếu trả này. */ return_no: z.string().regex(/^[A-Z0-9_.-]{1,40}$/).optional() }),
  output: z.object({ items: z.array(z.object({ step: z.string(), outcome: z.string(), code: z.string(), message: z.string(), actor_name: z.string(), created_at: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/hoa-don/don/:sale_id/nhat-ky' }, mcp: false, ai: 'read' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  async handler(ctx, i) {
    const rows = (await sql<{ step: string; outcome: string; code: string; message: string; actor_name: string; created_at: Date }>`
      SELECT g.step, g.outcome, g.code, g.message, g.actor_name, g.created_at FROM kiot_einvoice_log g JOIN kiot_einvoice e ON e.id = g.einvoice_id AND e.tenant_id = g.tenant_id JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id
        LEFT JOIN kiot_return r ON r.id = e.return_id AND r.tenant_id = e.tenant_id
       WHERE g.tenant_id = ${ctx.tenant.id}::bigint AND s.doc_ref = ${i.sale_id} AND r.return_no IS NOT DISTINCT FROM ${i.return_no ?? null}::text ORDER BY g.id DESC LIMIT 20`.execute(ctx.data.tx as unknown as Tx)).rows;
    return { items: rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() })) };
  },
});

const issuer = z.enum(['none', 'kiot', 'accounting']), RULE = '/api/v1/kiot/cai-dat/hoa-don';
export const einvoiceRuleGetAction = defineAction({
  id: 'kiot.einvoice-rule.get', title: 'Xem nơi phát hành hoá đơn điện tử', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ issuer }), expose: { http: { method: 'GET', path: RULE }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ issuer: await issuerOf(ctx.data.tx as unknown as Tx, ctx.tenant.id) }),
});
export const einvoiceRuleSetAction = defineAction({
  id: 'kiot.einvoice-rule.set', title: 'Đổi nơi phát hành hoá đơn điện tử', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ issuer, reason: z.string().trim().min(3).max(500) }), output: z.object({ issuer }), expose: { http: { method: 'PUT', path: RULE }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx;
    await setSetting(tx as never, { tenantId: ctx.tenant.id, actor: ctx.actor.id, can: (p) => ctx.can(p as `${string}:${string}`) }, EINVOICE_ISSUER_KEY, { value: i.issuer, reason: i.reason });
    return { issuer: await issuerOf(tx, ctx.tenant.id) };
  },
});
