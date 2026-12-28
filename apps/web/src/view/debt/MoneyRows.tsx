// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — VIEW phần tiền trong chi tiết đơn: từng khoản đã thu (kèm nút Sửa hình thức), ghi nợ, đã thu nợ, còn nợ, các lần thu nợ, nhật ký sửa. ADAPT open-pos@104b3075:react/src/features/orders/OrderDetailDialog.tsx:181.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { byOrigin, type MethodAmount, type OriginPart } from '../../model/debt/api';
import type { KeyedCall } from '../../model/http';
import type { OrderDetail } from '../../model/orders/api';
import { showMoney, sign, type Fmt } from '../../model/sale/money';
import { paidName } from '../../model/sale/vouchers';
import { FixSheet } from './DebtSheets';

interface Props { d: OrderDetail; call: KeyedCall; scope: string; canSell: boolean; onChanged: () => void; t: ShellT; f: Fmt }

export function MoneyRows({ d, call, scope, canSell, onChanged, t, f }: Props) {
  const [fixing, setFixing] = useState<OriginPart | null>(null);
  const names = (x: readonly MethodAmount[]) => x.map((l) => `${t(`method.${l.method}`)} ${showMoney(l.amount, f)}`).join(' + ');
  const canFix = (origin: string) => canSell && d.sale_status !== 'voided' && !(d.qr?.source === 'bank' && d.qr.status === 'paid' && byOrigin(d.payments).at(-1)?.origin_id === origin);
  const fix = (part: OriginPart, label: string) => (canFix(part.origin_id) ? <Btn size="sm" aria-label={t('fx_open', { what: label })} onClick={() => setFixing(part)}>{t('fx_edit')}</Btn> : null);
  return (
    <>
      {byOrigin(d.payments).map((p) => p.lines.map((l, i) => (
        <p key={`${p.origin_id}-${i}`} data-testid="paid-line"><span>{paidName(l, t)}</span><b>{showMoney(l.amount, f)} {i === 0 ? fix(p, paidName(l, t)) : null}</b></p>
      )))}
      {d.ship ? <p><span>{t('ship_collected')} ({names(d.ship.payments)})</span><b data-testid="ship-collected">{showMoney(d.ship.amount, f)}</b></p> : null}
      {sign(d.debt) > 0 ? (
        <>
          <p><span>{t('o_paid')}</span><b>{showMoney(d.paid_total, f)}</b></p>
          <p><span>{t('o_debt')}</span><b data-testid="debt-sold">{showMoney(d.debt, f)}</b></p>
          <p><span>{t('dt_collected')}</span><b data-testid="debt-collected">{showMoney(d.debt_collected, f)}</b></p>
          <p data-big><span>{t('dt_remaining')}</span><b data-testid="debt-remaining" className={sign(d.debt_remaining) > 0 ? 'ks-owed' : undefined}>{showMoney(d.debt_remaining, f)}</b></p>
        </>
      ) : null}
      {d.collections.length > 0 ? (
        <ul className="ks-by-method" aria-label={t('dt_history')}>
          {/* một phiếu thu nợ có thể chia cho nhiều đơn, ở đây chỉ hiện phần của đơn này nên chưa có nút sửa hình thức */}
          {d.collections.map((c, i) => <li key={`${c.receipt_no}-${i}`}><span>{c.receipt_no} · {dateTime(c.created_at, f)} · {c.created_by_name} · {t(`method.${c.method}`)}{c.reference ? ` · ${c.reference}` : ''}</span><b>{showMoney(c.amount, f)}</b></li>)}
        </ul>
      ) : null}
      {d.payment_edits.length > 0 ? (
        <ul className="ks-by-method" aria-label={t('fx_log')}>
          {d.payment_edits.map((e, i) => <li key={i}><span>{dateTime(e.created_at, f)} · {e.created_by_name}: {names(e.before)} → {names(e.after)}{e.reason ? ` (${e.reason})` : ''}</span></li>)}
        </ul>
      ) : null}
      {fixing ? <FixSheet call={call} scope={scope} part={fixing} onDone={() => { setFixing(null); onChanged(); }} onClose={() => setFixing(null)} t={t} f={f} /> : null}
    </>
  );
}
