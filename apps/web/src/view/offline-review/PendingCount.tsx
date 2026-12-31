// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:31 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — VIEW số đơn đang chờ duyệt cạnh mục menu; chỉ dựng cho người có quyền duyệt.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { usePendingCount } from '../../controller/offline-review/pending';
import type { KeyedCall } from '../../model/http';
import './offline-review.css';

export function PendingCount({ call, shown, t }: { call: KeyedCall; shown: boolean; t: ShellT }) {
  const n = usePendingCount(call, shown);
  return n > 0 ? <em className="om-count" data-testid="om-menu-count" title={t('om_pending', { n })} aria-label={t('om_pending', { n })}>{n}</em> : null;
}
