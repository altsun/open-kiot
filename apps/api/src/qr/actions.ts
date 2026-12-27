// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — cấu hình nhận tiền QR: cửa hàng gửi ảnh mã QR, ảnh phiếu bán, tài khoản nhận; quản trị xem mọi chi nhánh, đồng ý hoặc yêu cầu gửi lại. Theo open-pos TGS_POS_QR_Config và react/src/features/qrConfig.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { QR_BANKS, qrGroups, qrMissing, QR_REQUIRED } from '@open-kiot/retail-kernel';
import { loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { allConfigs, configBranch, configIn, configOf, configOut, QR_BODY_LIMIT, readImage, reviewConfig, submitConfig } from './cau-hinh.js';

const BASE = '/api/v1/kiot/cau-hinh-qr', ID = z.string().regex(/^\d{1,18}$/), QUAY = z.string().min(1).max(32), txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
const ofQuay = (ctx: ActionContext, i: { quay: string }) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay), ofConfig = (ctx: ActionContext, i: { id: string }) => configBranch(txOf(ctx), ctx.tenant.id, i.id);

export const qrConfigGetAction = defineAction({
  id: 'kiot.qr-config.get', title: 'Cấu hình nhận tiền QR của cửa hàng', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofQuay,
  input: z.object({ quay: QUAY }),
  output: z.object({ branch: z.string(), config: configOut.nullable(), missing: z.array(z.enum(QR_REQUIRED)), configured: z.boolean(), banks: z.array(z.object({ bin: z.string(), code: z.string(), name: z.string() })) }),
  expose: { http: { method: 'GET', path: BASE }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const branch = (await loadQuay(txOf(ctx), ctx.tenant.id, i.quay)).chiNhanh, config = await configOf(txOf(ctx), ctx.tenant.id, branch);
    const missing = qrMissing(config ? { ...config, qr_image: config.has_qr, bill_image: config.has_bill } : {});
    return { branch, config, missing, configured: !missing.length, banks: [...QR_BANKS] };
  },
});

export const qrConfigSubmitAction = defineAction({
  id: 'kiot.qr-config.submit', title: 'Cửa hàng gửi cấu hình nhận tiền QR', permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'], branchOf: ofQuay,
  input: configIn.extend({ quay: QUAY }), output: configOut,
  expose: { http: { method: 'POST', path: BASE, bodyLimit: QR_BODY_LIMIT }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.qr-config', objectId: (_i, o) => o.id },
  handler: async (ctx, { quay, ...i }) => submitConfig(ctx, (await loadQuay(txOf(ctx), ctx.tenant.id, quay)).chiNhanh, i),
});

export const qrConfigImageAction = defineAction({
  id: 'kiot.qr-config.image', title: 'Ảnh mã QR, ảnh phiếu bán của cửa hàng', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofConfig,
  input: z.object({ id: ID, which: z.enum(['qr_image', 'bill_image']) }), output: z.object({ file_name: z.string(), content_type: z.string(), /** base64 */ data: z.string() }),
  expose: { http: { method: 'GET', path: `${BASE}/:id/anh` }, mcp: false, ai: 'deny' },
  handler: (ctx, i) => readImage(txOf(ctx), ctx.tenant.id, i.id, i.which),
});

const shopRow = z.object({ branch: z.string(), counters: z.array(z.string()), groups: z.array(z.enum(['full', 'no_qr', 'no_bill', 'missing', 'approved'])), config: configOut.nullable() });
export const qrConfigOverviewAction = defineAction({
  id: 'kiot.qr-config.overview', title: 'Tổng hợp cấu hình QR của mọi cửa hàng', permission: 'kiot:cau-hinh-sua', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ shops: z.array(shopRow) }),
  expose: { http: { method: 'GET', path: `${BASE}/tong-hop` }, mcp: false, ai: 'read' },
  async handler(ctx) {
    const tx = txOf(ctx), t = ctx.tenant.id, scope = ctx.branchScope;
    const shops = (await sql<{ branch: string; counters: string[] }>`SELECT chi_nhanh AS branch, array_agg(code || ' · ' || name ORDER BY code) AS counters FROM kiot_quay
      WHERE tenant_id = ${t}::bigint AND (${scope === null} OR chi_nhanh = ANY(${[...(scope ?? [])]}::text[])) GROUP BY chi_nhanh`.execute(tx)).rows;
    const configs = await allConfigs(tx, t, scope), known = new Set(shops.map((s) => s.branch));
    const all = [...shops, ...[...configs.keys()].filter((b) => !known.has(b)).map((branch) => ({ branch, counters: [] as string[] }))].sort((a, b) => (a.branch < b.branch ? -1 : 1));
    return { shops: all.map((s) => { const c = configs.get(s.branch) ?? null; return { ...s, config: c, groups: qrGroups({ hasQr: !!c?.has_qr, hasBill: !!c?.has_bill, status: c?.status ?? '' }) }; }) };
  },
});

export const qrConfigReviewAction = defineAction({
  id: 'kiot.qr-config.review', title: 'Đồng ý hoặc yêu cầu gửi lại cấu hình QR', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'], branchOf: ofConfig,
  /** submit_count: bản đang xem; cửa hàng gửi lại giữa chừng thì phải tải lại. */
  input: z.object({ id: ID, status: z.enum(['approved', 'rejected']), note: z.string().trim().max(1000).default(''), submit_count: z.number().int().min(1) }), output: configOut,
  expose: { http: { method: 'POST', path: `${BASE}/:id/duyet` }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.qr-config', objectId: (i) => i.id },
  handler: (ctx, i) => reviewConfig(ctx, i),
});
