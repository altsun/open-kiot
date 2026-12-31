// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — kiểu bảng .bz-table của lõi cho các màn quầy. Chỉ lấy khung, đầu và chân bảng: nạp cả screen-css thì nút, ô nhập của máy bán đổi theo; con trỏ tay và nền khi rê chuột chỉ hợp với bảng bấm được.
import { SCREEN_CSS } from '@bizcity/web-shell/screen-css';

export const TABLE_CSS = SCREEN_CSS.split('\n').filter((l) => /^\.bz-table(\{| t[hd][,{]| tfoot )/.test(l)).join('\n');
