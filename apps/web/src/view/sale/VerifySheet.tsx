// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — VIEW kết quả kiểm giỏ. ADAPT open-pos@104b3075:react/src/features/checkout/VerifyDialog.tsx.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { showMoney, showQty, type Fmt } from '../../model/sale/money';
import type { Issue } from '../../model/sale/verify';
import { taxLabel } from './LinesTable';

const QTY = ['stock', 'held', 'need', 'qty'];

export function VerifySheet({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const { report: r } = s;
  if (!r) return null;
  const text = (x: Issue) => t(`kt_${x.code}`, Object.fromEntries(Object.entries(x.params).map(([k, v]) => [k, x.code === 'price' && k !== 'unit' ? showMoney(v, f) : QTY.includes(k) || ((x.code === 'qty_down' || x.code === 'whole') && k !== 'unit') ? showQty(v, f) : x.code === 'tax' ? taxLabel(v) : v])));
  const row = (x: Issue, i: number, bad: boolean) => <li key={`${x.key}${x.code}${i}`} data-bad={bad || undefined}><b>{x.name}</b> <code>{x.sku}</code><p>{text(x)}</p></li>;
  const stop = r.blockers.length > 0;
  return (
    <Sheet open title={t(stop ? 'kt_stop' : 'kt_changed')} onClose={s.closeReport}
      footer={<>{r.blockers.some((b) => b.key) ? <Btn tone="danger" onClick={s.dropBlocked}>{t('kt_drop')}</Btn> : null}<Btn tone={stop ? undefined : 'primary'} autoFocus onClick={s.closeReport}>{t('kt_ok')}</Btn></>}>
      <div className="ks-form" data-testid="verify">
        <small>{t(stop ? 'kt_stop_hint' : 'kt_changed_hint')}</small>
        <ul className="ks-issues">{r.blockers.map((x, i) => row(x, i, true))}{r.changes.map((x, i) => row(x, i, false))}</ul>
      </div>
    </Sheet>
  );
}
