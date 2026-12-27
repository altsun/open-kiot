// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:26 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CT — VIEW chứng từ gốc trong hộp hoá đơn: phiếu bán (giờ, khách, thu ngân, thanh toán) hoặc phiếu trả (mọi dòng khách trả, tiền hoàn, lý do). ADAPT open-pos@104b3075:react/src/features/einvoice/LedgerBillView.tsx.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import type { EinvoiceApi, ReturnDoc, SaleDoc } from '../../model/einvoice/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, type Fmt } from '../../model/sale/money';
import { useState } from 'react';

const Fields = ({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) => <dl className="ks-ei-doc">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '-'}</dd></div>)}</dl>;

export function SaleCard({ no, doc, t, f }: { no: string; doc: SaleDoc; t: ShellT; f: Fmt }) {
  const paid = [...doc.payments.map((p) => `${t(`method.${p.method}`)} ${showMoney(p.amount, f)}`), ...(/^0(\.0*)?$/.test(doc.debt) ? [] : [`${t('method.CONGNO')} ${showMoney(doc.debt, f)}`])].join(', ');
  return (
    <section aria-label={t('ei_doc_sale')}>
      <Fields rows={[[t('ei_doc_sale'), no], [t('ei_time'), dateTime(doc.created_at, f)], [t('customer_label'), [doc.customer || t('walk_in'), doc.phone].filter(Boolean).join(' · ')], [t('cashier'), doc.cashier], [t('o_total'), showMoney(doc.total, f)], [t('ei_doc_paid'), paid]]} />
    </section>
  );
}

export function ReturnCard({ api, returnNo, t, f }: { api: EinvoiceApi; returnNo: string; t: ShellT; f: Fmt }) {
  const [turn, setTurn] = useState(0), { got } = useLoaded<ReturnDoc>(`${returnNo}:${turn}`, () => api.returnDoc(returnNo));
  if (!got) return null;
  if ('error' in got) return <p className="ks-warn" role="alert">{t('ei_doc_failed')} {cashierError(got.error, [], t, f).title} <Btn size="sm" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn></p>;
  const d = got.data;
  return (
    <section aria-label={t('ei_doc_return')}>
      <Fields rows={[[t('ei_doc_return'), d.return_no], [t('ei_time'), dateTime(d.created_at, f)], [t('ei_doc_original'), d.sale_no], [t('customer_label'), [d.partner_name || t('walk_in'), d.partner_phone].filter(Boolean).join(' · ')], [t('cashier'), d.created_by_name], [t('return_by'), t(`method.${d.refund_method}`)]]} />
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('ei_doc_returned')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('amount')}</th></tr></thead>
          <tbody>{d.lines.map((l) => <tr key={l.line_key}><td>{l.name}<small>{l.sku}</small></td><td className="ks-num">{showQty(l.qty, f)} {l.unit}</td><td className="ks-num">{showMoney(l.refund, f)}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="ks-due"><span>{t('ei_adjust_reason', { reason: d.reason })}</span><b>{showMoney(d.total, f)}</b></p>
    </section>
  );
}
