// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — MODEL hiệu ứng động của giao diện theo dịp: giao diện nào có, máy này bật hay tắt. PORT open-pos@104b3075:react/src/features/sale/hieuUng.ts.
import type { ThemeKey } from './theme';

export const EFFECTS = { noel: 'noel', tet_am_lich: 'tet', van_hoa_viet_nam: 'van-hoa' } as const satisfies Partial<Record<ThemeKey, string>>;
export type Effect = (typeof EFFECTS)[keyof typeof EFFECTS];
/** null = giao diện không có hiệu ứng: không hiện nút, không vẽ gì. */
export const effectOf = (theme: ThemeKey): Effect | null => (theme in EFFECTS ? EFFECTS[theme as keyof typeof EFFECTS] : null);

export const EFFECT_SLOT = 'open-kiot:hieu-ung';
/** Máy đã chọn thì theo máy; chưa chọn thì bật, trừ máy đặt giảm chuyển động. */
export const effectsOn = (saved: string | null, reduced: boolean): boolean => (saved === 'bat' ? true : saved === 'tat' ? false : !reduced);
