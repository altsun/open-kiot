// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:33 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-3 — chương trình bán hàng đang chạy hôm nay của chi nhánh cho màn Chính sách bán hàng: đọc chương trình khuyến mại của Kiot kèm tên mặt hàng. Theo open-pos@104b3075:react/src/features/backoffice/policyRows.ts#runningAt; OpenPOS đọc từ kế toán.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { itemsOf, KINDS, optionsIn, ruleIn, ruleMismatch } from '../khuyen-mai/luat.js';
import { PROGRAM_COLS, type ProgramRow } from '../khuyen-mai/nap.js';
import { today } from '../quy/nap.js';
import { chiNhanh, get, ky } from './ban-hang.js';

const s = z.string(), ngay = (d: Date | null) => (d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d) : null);
const RULES = z.array(ruleIn).min(1);
const ct = z.object({ id: s, code: s, name: s, kind: z.enum(KINDS), from: s.nullable(), to: s.nullable(), branches: z.array(s), auto_apply: z.boolean(), allow_stack: z.boolean(), version: z.number(), options: optionsIn, rules: z.array(ruleIn), problem: z.enum(['', 'RULES', 'ITEMS']) });
export const chinhSachAction = defineAction({
  id: 'kiot.promo.running', title: 'Chương trình bán hàng đang chạy hôm nay của chi nhánh', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural', expose: get('chinh-sach'),
  input: z.object({ chi_nhanh: ky.chi_nhanh }), output: z.object({ at: s, chi_nhanh: s, items: z.array(ct), products: z.array(z.object({ item_id: s, sku: s, name: s })) }),
  async handler(ctx, i) {
    const { tx, cn } = await chiNhanh(ctx, i.chi_nhanh), t = ctx.tenant.id, at = today();
    // chạy trong hôm nay theo giờ cửa hàng; chương trình chỉ cho đơn sỉ không áp ở quầy nên không hiện
    const { rows } = await sql<ProgramRow>`SELECT ${PROGRAM_COLS} FROM kiot_khuyen_mai WHERE tenant_id = ${t}::bigint AND active AND archived_at IS NULL AND (cardinality(chi_nhanh) = 0 OR ${cn} = ANY(chi_nhanh))
      AND (start_at IS NULL OR start_at < (${at}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND (end_at IS NULL OR end_at > ${at}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND (coalesce(jsonb_array_length(options->'order_types'), 0) = 0 OR options->'order_types' ? 'retail') ORDER BY priority, id DESC`.execute(tx);
    const doc = rows.map((r) => ({ r, rules: RULES.safeParse(r.rules), options: optionsIn.safeParse(r.options) })), can = (d: (typeof doc)[number]) => [...(d.rules.success ? itemsOf(d.rules.data).all : []), ...((d.options.success && d.options.data.scope_items) || [])], ids = [...new Set(doc.flatMap(can))];
    const products = ids.length ? (await sql<{ item_id: string; sku: string; name: string }>`SELECT id AS item_id, code AS sku, name FROM cc_items WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[]) ORDER BY code`.execute(tx)).rows : [], co = new Set(products.map((p) => p.item_id));
    return { at, chi_nhanh: cn, products, items: doc.map((d) => {
      const { r, rules, options } = d;
      const hong = !rules.success || !options.success || ruleMismatch(r.kind, rules.data) !== null;
      return { id: r.id, code: r.code, name: r.name, kind: r.kind, from: ngay(r.start_at), to: ngay(r.end_at && new Date(r.end_at.getTime() - 1)), branches: r.chi_nhanh, auto_apply: r.auto_apply, allow_stack: r.allow_stack, version: r.version,
        options: options.success ? options.data : {}, rules: hong || !rules.success ? [] : rules.data, problem: hong ? 'RULES' as const : can(d).some((x) => !co.has(x)) ? 'ITEMS' as const : '' as const };
    }) };
  },
});
