// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:36 PM Johnny Chu - Chu Hoàng Anh] L1-IN-BILL — VIEW báo bill chưa in được, có nút in lại; nằm ở màn bán vì hộp kết quả của đơn đó có thể đã đóng.
import { useSyncExternalStore } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { bills } from '../../controller/print/useBill';

export function PrintNotice({ t }: { t: ShellT }) {
  const failed = useSyncExternalStore(bills.subscribe, bills.failed);
  return failed.length === 0 ? null : (
    <div className="ks-unprinted" role="alert">
      {failed.map((j) => <p key={j.id}><span>{t('print_failed', { no: j.no })}</span><Btn size="sm" tone="primary" onClick={() => void bills.run(j)}>{t('reprint')}</Btn><Btn size="sm" onClick={() => bills.drop(j.id)}>{t('print_drop')}</Btn></p>)}
    </div>
  );
}
