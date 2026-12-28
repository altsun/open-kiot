// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — tải tệp máy chủ trả trong JSON xuống máy.
import { tracker, type Tracked } from '../model/activity/tracker';

export function saveFile(x: { filename: string; content_type: string; content: string | Uint8Array }, as: Tracked = 'report_export'): void {
  const url = URL.createObjectURL(new Blob([x.content], { type: x.content_type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: x.filename });
  document.body.append(a);
  a.click();
  tracker.push(as); // P5-NK
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
