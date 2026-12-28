// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:55 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — MODEL thuần lịch sử hoàn hàng: chữ từng ô, tên khách, hàng hoàn, bảng Excel theo các phiếu đang lọc. ADAPT open-pos@104b3075:react/src/features/returns/returnRows.ts.
import { dateTime } from '@bizcity/web-shell/format';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { showQty, sum, type Fmt } from '../sale/money';
import { fileStamp, num, sheetFile } from '../stock/sheet';
import type { ReturnRow } from './api';

export const itemsOf = (rows: readonly Pick<ReturnRow, 'items'>[]): string => fromScaled(rows.reduce((n, r) => n + toScaled(r.items, SCALE.qty), 0n), SCALE.qty);
export const customerName = (r: Pick<ReturnRow, 'partner_name' | 'partner_phone'>, t: ShellT): string => r.partner_name || r.partner_phone || t('walk_in');
export const goodsText = (r: Pick<ReturnRow, 'goods'>, t: ShellT, f: Fmt): string => r.goods.map((g) => `${showQty(g.qty, f)} ${g.unit} ${g.name}${g.condition === 'bad' ? ` (${t('ra_bad')})` : ''}`).join('; ');
/** Nhãn kèm lý do: quá hạn đã duyệt, khách không còn đủ điểm để trừ. */
export const tagsOf = (r: Pick<ReturnRow, 'late' | 'points_short'>, t: ShellT, f: Fmt): string[] => [...(r.late ? [t('return_late_tag')] : []), ...(r.points_short ? [t('return_points_short', { n: showQty(r.points_short, f) })] : [])];
export const reasonText = (r: ReturnRow, t: ShellT, f: Fmt): string => { const tags = tagsOf(r, t, f); return tags.length ? `${r.reason} (${tags.join(', ')})` : r.reason; };
export const methodText = (r: Pick<ReturnRow, 'refund_method'>, t: ShellT): string => t(`method.${r.refund_method}`);

/** Đúng các phiếu đang lọc, kèm hàng hoàn và một dòng cộng; tiền và số món là ô số. */
export function returnsSheet(rows: readonly ReturnRow[], range: { from: string; to: string }, t: ShellT, f: Fmt, now = new Date()) {
  return sheetFile(`hoan-hang-${range.from}-${range.to}-${fileStamp(now)}`, [
    [t('stt'), t('return_no'), t('return_sale'), t('return_customer'), t('return_phone'), t('o_total'), t('return_items'), t('return_date'), t('return_reason'), t('return_by'), t('return_goods')],
    ...rows.map((r, i) => [String(i + 1), r.return_no, r.sale_no, customerName(r, t), r.partner_phone, num(r.total), num(r.items), dateTime(r.created_at, f), reasonText(r, t, f), methodText(r, t), goodsText(r, t, f)]),
    ['', t('return_sum', { n: rows.length }), '', '', '', num(sum(rows.map((r) => r.total))), num(itemsOf(rows)), '', '', '', ''],
  ]);
}
