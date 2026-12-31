// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — VIEW chờ trước khi có khung màn: tự mang token và kiểu ui-kit, vì lúc này chưa màn nào nạp kiểu.
import { State, UiKitStyles } from '@bizcity/web-shell/ui-kit';

export const Waiting = ({ text }: { text: string }) => <><UiKitStyles /><State kind="loading" title={text} /></>;
