// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:39 PM Johnny Chu - Chu Hoàng Anh] L1-HANG-LO — MODEL thuần: câu về lô khi quét mã vạch dán theo lô (số lô, hạn, còn mấy ngày, tồn của lô). Chỉ để thu ngân nhìn; lô thật sự trừ kho do máy chủ chọn theo hạn gần trước.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { showQty, sign, type Fmt } from './money';

/** `days_left` âm = đã quá hạn, null = lô không khai hạn; `qty` = tồn của lô ở kho của quầy. */
export interface ScannedLot { lot_no: string; exp_date: string | null; days_left: number | null; qty: string }

export const lotExpired = (l: ScannedLot): boolean => l.days_left !== null && l.days_left < 0;
/** Cần thu ngân dừng lại xem: lô quá hạn hoặc không còn ở kho. */
export const lotBad = (l: ScannedLot): boolean => lotExpired(l) || sign(l.qty) <= 0;
export function lotText(l: ScannedLot, t: ShellT, f: Fmt): string {
  const day = l.exp_date?.split('-').reverse().join('/') ?? '';
  const due = l.days_left === null ? t('lot_no_exp') : l.days_left < 0 ? t('lot_expired', { date: day, n: -l.days_left }) : l.days_left === 0 ? t('lot_today', { date: day }) : t('lot_left', { date: day, n: l.days_left });
  return [t('lot_no', { no: l.lot_no || '—' }), due, sign(l.qty) > 0 ? t('lot_qty', { qty: showQty(l.qty, f) }) : t('lot_none')].join(' · ');
}
