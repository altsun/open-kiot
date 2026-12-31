// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:14 PM Johnny Chu - Chu Hoàng Anh] L4-MENU-MOI — MODEL: mục menu mới có, đeo chấm tới khi máy này mở màn đó một lần. PORT open-pos@104b3075:includes/class-tgs-pos-header-menu.php:144-163 (mục có cờ mới; nhóm có mục mới bên trong cũng đeo chấm), react/src/features/sale/header/PosHeader.tsx:21.
import { REVIEW_HASH } from './offline-review/api';
import { ONLINE_HASH } from './online/api';

/** Màn vừa có thêm. Thêm màn mới thì thêm một dòng; người dùng đã quen thì bỏ dòng cũ đi. */
export const NEW_PAGES: readonly string[] = [pageKey(ONLINE_HASH), 'kiot.kho-qua', pageKey(REVIEW_HASH)];

/** '#/don-online/5?x=1' và '#/don-online' là một màn. */
export function pageKey(hash: string): string { return hash.replace(/^#?\/?/, '').split(/[/?]/)[0]!; }
export const isNewPage = (hash: string, seen: ReadonlySet<string>, news = NEW_PAGES): boolean => news.includes(pageKey(hash)) && !seen.has(pageKey(hash));
/** Nhóm đang đóng thì không ai thấy chấm ở mục con: nhóm đeo chấm khi còn mục mới chưa mở. `keys` bỏ trống khi chưa biết nhóm có mục nào. */
export const hasNews = (seen: ReadonlySet<string>, keys?: readonly string[], news = NEW_PAGES): boolean => news.some((k) => !seen.has(k) && (keys ? keys.includes(k) : k.includes('.')));
