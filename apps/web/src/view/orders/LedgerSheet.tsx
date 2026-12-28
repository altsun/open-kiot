// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:13 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — VIEW một phiếu bán kế toán lập: chỉ xem, không có nút thao tác nào ngoài Đóng. ADAPT open-pos@104b3075:react/src/features/orders/OrderDetailDialog.tsx:215.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Sheet, State } from '@bizcity/web-shell/ui-kit';
import type { Ledger } from '../../controller/orders/useLedger';
import type { LedgerDetail } from '../../model/orders/ledger';
import { methodText } from '../../model/orders/list';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';
import { topOnly } from '../top-only';

export function LedgerSheet({ l, onClose, t, f }: { l: Ledger; onClose: () => void; t: ShellT; f: Fmt }) {
  const d = l.detail && 'data' in l.detail ? l.detail.data : null, failed = l.detail && 'error' in l.detail ? l.detail.error : null;
  const e = failed ? cashierError(failed, [], t, f) : null, missing = (failed as { status?: number } | null)?.status === 404;
  return (
    <Sheet open title={d ? t('ol_kt.title', { no: d.doc_no }) : t('o_detail_loading')} onClose={topOnly(onClose)}>
      {d ? <Detail d={d} t={t} f={f} /> : e ? <State kind="error" error={{ message: missing ? t('ol_kt.gone') : e.title, hint: missing ? undefined : e.hint, code: e.code }} /> : <State kind="loading" />}
    </Sheet>
  );
}

function Detail({ d, t, f }: { d: LedgerDetail; t: ShellT; f: Fmt }) {
  const row = (label: string, value: ReactNode, big = false) => <p data-big={big || undefined}><span>{label}</span><b>{value}</b></p>;
  return (
    <div className="ks-form ks-result" data-testid="ledger-detail">
      <p className="ks-warn" role="note">{t('ol_kt.view_only')}</p>
      {row(t('customer'), d.partner_name || d.partner_phone || t('walk_in'))}
      {d.partner_phone ? row(t('o_phone'), d.partner_phone) : null}
      {row(t('o_created'), dateTime(d.created_at, f))}
      {d.channel ? row(t('source'), d.channel) : null}
      {d.note ? <div className="ks-order-note"><b>{t('o_note')}:</b> {d.note}</div> : null}
      <div className="ks-lines"><table>
        <thead><tr><th>{t('item')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('price')}</th><th className="ks-num">{t('discount')}</th><th className="ks-num">{t('amount')}</th></tr></thead>
        <tbody>{d.lines.map((l) => (
          <tr key={l.line_key}>
            <td>{l.is_gift ? <em className="ks-tag">{t('o_gift')}</em> : null}{l.name}<small>{l.sku} · {l.unit}</small></td>
            <td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.unit_price, f)}</td><td className="ks-num">{showMoney(l.discount, f)}</td><td className="ks-num">{showMoney(l.gross, f)}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {row(t('goods_and_tax'), `${showMoney(d.before_tax, f)} / ${showMoney(d.tax, f)}`)}
      {row(t('sum'), showMoney(d.total, f), true)}
      {d.payments.map((p, i) => <p key={i}><span>{methodText(p.method, t)}</span><b>{showMoney(p.amount, f)}</b></p>)}
      {row(t('o_paid'), showMoney(d.paid, f))}
      {sign(d.debt) > 0 ? row(t('o_debt'), showMoney(d.debt, f)) : null}
    </div>
  );
}
