// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — khuôn chương trình điểm thành viên nhận qua API (cài đặt, hạng, các chương trình tích). Kiểm nội dung theo open-ketoan@e387cf7f4:modules/loyalty/api/domain/program-draft.ts: báo mọi lỗi một lần; chương trình đã lưu chỉ tắt, không bỏ.
import { z } from 'zod';
import type { PointPolicy } from '@open-kiot/retail-kernel';
import { ITEM } from '../khuyen-mai/luat.js';

const DEC = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Số dạng chuỗi, tối đa 2 số lẻ');
const AT = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/, 'Thời điểm ISO 8601 kèm múi giờ').nullable().default(null);
const PTS = z.number().int().min(0).max(100_000_000);
export const EARN_KINDS = ['amount', 'item', 'multiply', 'bonus'] as const;

const policy = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Mã chương trình: chữ, số, dấu . _ -'), title: z.string().trim().min(1).max(200), kind: z.enum(EARN_KINDS),
  active: z.boolean().default(false), priority: z.number().int().min(0).max(100000).default(100), start_at: AT, end_at: AT,
  branches: z.array(z.string().regex(/^[A-Z0-9_.-]{1,20}$/)).max(500).default([]),
  /** Đơn tối thiểu; '0' = không cần. Mức điểm tối đa mỗi đơn và số ngày giữ điểm: 0 = không giới hạn. */
  min_order: DEC.default('0'), max_points: PTS.default(0), keep_days: z.number().int().min(0).max(36500).default(0),
  /** amount, multiply: cứ `earn_unit` đồng được `earn_rate` điểm; multiply cộng thêm (multiplier − 1) lần. */
  earn_rate: DEC.default('1'), earn_unit: DEC.default('1000'), multiplier: DEC.default('2'),
  items: z.array(z.object({ item_id: ITEM, points: DEC })).max(1000).default([]),
  levels: z.array(z.object({ min_amount: DEC, points: PTS })).max(100).default([]),
});
const tier = z.object({ key: z.string().regex(/^[a-z0-9_-]{1,50}$/, 'Mã hạng: chữ thường, số, dấu _ -'), name: z.string().trim().min(1).max(100), min_points: PTS, multiplier: DEC.default('1') });
export const programIn = z.object({
  settings: z.object({ earn: z.boolean().default(false), tier_multiplier: z.boolean().default(false), label: z.string().trim().min(1).max(50).default('điểm') }).default({ earn: false, tier_multiplier: false, label: 'điểm' }),
  tiers: z.array(tier).max(50).default([]),
  policies: z.array(policy).max(500).default([]),
});
export type ProgramContent = z.infer<typeof programIn>;
export const EMPTY_PROGRAM: ProgramContent = { settings: { earn: false, tier_multiplier: false, label: 'điểm' }, tiers: [], policies: [] };

export interface Finding { code: string; field: string; message: string }
const dup = (keys: string[]) => keys.findIndex((k, i) => keys.indexOf(k) !== i);

/** Mọi lỗi của bản mới so với bản đang chạy. */
export function checkProgram(p: ProgramContent, base: ProgramContent): Finding[] {
  const f: Finding[] = [], add = (code: string, field: string, message: string) => f.push({ code, field, message });
  const t = dup(p.tiers.map((x) => x.key)), c = dup(p.policies.map((x) => x.code.toUpperCase()));
  if (t >= 0) add('TIER_DUPLICATE', `tiers.${t}.key`, `Mã hạng ${p.tiers[t]!.key} trùng`);
  p.tiers.forEach((x, i) => { if (Number(x.multiplier) <= 0) add('FIELD_REQUIRED', `tiers.${i}.multiplier`, `Hạng ${x.key}: hệ số nhân phải lớn hơn 0`); });
  if (c >= 0) add('CODE_DUPLICATE', `policies.${c}.code`, `Mã chương trình ${p.policies[c]!.code} trùng`);
  p.policies.forEach((x, i) => {
    const bad = (field: string, message: string) => add('FIELD_REQUIRED', `policies.${i}.${field}`, `Chương trình ${x.code}: ${message}`);
    if (x.start_at && x.end_at && Date.parse(x.start_at) >= Date.parse(x.end_at)) bad('end_at', 'ngày bắt đầu phải trước ngày kết thúc');
    if (x.kind === 'amount' || x.kind === 'multiply') {
      if (Number(x.earn_unit) <= 0) bad('earn_unit', 'số tiền cho mỗi lần tích phải lớn hơn 0');
      if (Number(x.earn_rate) <= 0) bad('earn_rate', 'số điểm mỗi lần tích phải lớn hơn 0');
      if (x.kind === 'multiply' && Number(x.multiplier) <= 1) bad('multiplier', 'hệ số nhân điểm phải lớn hơn 1');
    } else if (x.kind === 'item') {
      if (!x.items.length || x.items.some((r) => Number(r.points) <= 0)) bad('items', 'cần ít nhất một mặt hàng, số điểm lớn hơn 0');
      if (dup(x.items.map((r) => r.item_id)) >= 0) bad('items', 'có mặt hàng khai hai lần');
    } else if (!x.levels.length || x.levels.some((r) => r.points <= 0)) bad('levels', 'cần ít nhất một mức đơn, điểm thưởng lớn hơn 0');
  });
  const now = new Set(p.policies.map((x) => x.code.toUpperCase()));
  for (const x of base.policies) if (!now.has(x.code.toUpperCase())) add('POLICY_REMOVED', 'policies', `Chương trình ${x.code} đã lưu: tắt hoặc đặt ngày kết thúc, không bỏ khỏi danh sách`);
  return f;
}
/** Khuôn API trùng khuôn của retail-kernel. */
export const policiesOf = (p: ProgramContent): readonly PointPolicy[] => p.policies;
