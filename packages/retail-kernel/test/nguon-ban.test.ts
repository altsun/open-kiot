// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — khớp nguồn bán của đơn; danh sách sẵn có đối chiếu open-ketoan modules/pos/api/domain/channels.ts:22-37.
import { describe, expect, it } from 'vitest';
import { matchSaleSource, SEED_SALE_SOURCES } from '../src/index.js';

const code = (input: string | undefined, list = SEED_SALE_SOURCES) => { const m = matchSaleSource(list, input); return m.ok ? m.source.code : m.reason; };
const tat = (...codes: string[]) => SEED_SALE_SOURCES.map((s) => (codes.includes(s.code) ? { ...s, active: false } : s));

describe('L2-NB nguồn bán', () => {
  it('14 nguồn sẵn có đúng mã, thứ tự và loại như POS cũ', () => {
    expect(SEED_SALE_SOURCES.map((s) => s.code)).toEqual(['GAN_SHOP', 'GIOI_THIEU', 'HOTLINE', 'ZALO', 'WEBSITE', 'KHAC', 'FACEBOOK_CT', 'FACEBOOK_CN', 'IG_TIKTOK_CT', 'IG_TIKTOK_CN', 'LIVESTREAM_CT', 'LIVESTREAM_CN', 'TMDT_SHOPEE', 'TMDT_LAZADA']);
    expect(SEED_SALE_SOURCES.map((s) => s.sortOrder)).toEqual(Array.from({ length: 14 }, (_, i) => (i + 1) * 10));
    expect(SEED_SALE_SOURCES.filter((s) => s.kind === 'offline').map((s) => s.code)).toEqual(['GAN_SHOP', 'GIOI_THIEU', 'HOTLINE', 'KHAC']);
  });
  it('trống hoặc tai_quay ra Gần shop kể cả khi đã ngừng; mã không kể hoa thường; mã không trùng thì theo tên', () => {
    for (const x of [undefined, '', '  ', 'tai_quay']) expect([x, code(x)]).toEqual([x, 'GAN_SHOP']);
    expect(code('', tat('GAN_SHOP'))).toBe('GAN_SHOP');
    expect(code('', SEED_SALE_SOURCES.filter((s) => s.code !== 'GAN_SHOP').map((s) => ({ ...s, active: s.code === 'ZALO' })))).toBe('ZALO');
    expect([code('zalo'), code('tmđt-shopee'), code('  Livestream   CT ')]).toEqual(['ZALO', 'TMDT_SHOPEE', 'LIVESTREAM_CT']);
  });
  it('nguồn lạ hoặc đã ngừng thì không nhận', () => {
    expect([code('TIKTOK'), code('ZALO', tat('ZALO')), code('Zalo', tat('ZALO')), code('', [])]).toEqual(['unknown', 'inactive', 'inactive', 'unknown']);
  });
});
