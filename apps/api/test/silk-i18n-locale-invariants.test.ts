// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-28 10:08 PM Johnny Chu - Chu Hoàng Anh] SILK-I18N-R01 — dùng lại Silk chuẩn của lõi hoanganh8389/open-silk:platform.i18n-locale-invariants@0.1.0
//   (ghim ở open-backend v0.9.17, biên nhận docs/receipts/SILK-I18N-R01.json), luật R01: bản tiếng Việt là nguồn và bắt buộc; bản dịch có khoá không có trong
//   tiếng Việt hoặc tham số {…} khác tiếng Việt thì bị từ chối. Không chép bộ kiểm: gọi thẳng messageErrors của lõi (@bizcity/platform/core/i18n) trên ĐÚNG bộ chữ
//   saleT dùng lúc chạy (CATALOGS của apps/web). Test nằm ở apps/api vì apps/web không phụ thuộc @bizcity/platform (gói chạy trên máy chủ).
//   Luật dạng khoá (KEY_RE) của lõi chỉ áp cho catalog khai ở máy chủ bằng defineMessages; makeT của web-shell không có luật đó (khoá `err.BANK_NOT_CONNECTED` hợp lệ ở web),
//   nên lỗi "khoá sai khuôn" được bỏ riêng, theo đúng câu chữ của lõi 0.9.17 — lõi đổi câu chữ thì test đỏ (lỗi lộ ra), không lặng lẽ qua.
import { describe, expect, it } from 'vitest';
import { messageErrors } from '@bizcity/platform/core/i18n';
import { CATALOGS, SALE_NS } from '../../web/src/i18n/sale';

const keyShapeOnly = (e: string) => e.endsWith(' khoá sai khuôn');
const r01 = (cat: Record<string, Record<string, string>>) => messageErrors(SALE_NS, cat as never).filter((e) => !keyShapeOnly(e));

describe('Silk platform.i18n-locale-invariants R01 trên bộ chữ màn bán', () => {
  it('bộ chữ thật: mọi khoá tiếng Anh có trong tiếng Việt, cùng tham số', () => {
    const cat = { vi: CATALOGS.vi[SALE_NS], en: CATALOGS.en[SALE_NS] };
    expect(Object.keys(cat.vi).length).toBeGreaterThan(500);
    expect(Object.keys(cat.en).length).toBeGreaterThan(500);
    expect(r01(cat)).toEqual([]);
  });

  it('bộ kiểm của lõi bắt đúng hai lỗi R01 trên bộ chữ thật bị sửa hỏng (đỏ trước)', () => {
    const vi = CATALOGS.vi[SALE_NS];
    const withParam = Object.entries(vi).find(([, v]) => /\{[a-zA-Z_]+\}/.test(v));
    expect(withParam, 'cần một câu có tham số để thử').toBeTruthy();
    const [k] = withParam!;
    const en = { ...CATALOGS.en[SALE_NS], 'khoa.chi.co.o.ban.anh': 'Only in English', [k]: 'No placeholder here' };
    const errs = r01({ vi, en });
    expect(errs.some((e) => e.startsWith('en:khoa.chi.co.o.ban.anh') && e.includes('không có trong bản tiếng Việt'))).toBe(true);
    expect(errs.some((e) => e.startsWith(`en:${k} tham số`))).toBe(true);
    expect(errs).toHaveLength(2);
  });

  it('thiếu bản tiếng Việt ⇒ bị từ chối', () => {
    expect(messageErrors(SALE_NS, { en: CATALOGS.en[SALE_NS] } as never)).toContain('thiếu bản tiếng Việt (ngôn ngữ nguồn)');
  });
});
