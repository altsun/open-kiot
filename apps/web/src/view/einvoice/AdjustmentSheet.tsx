// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:46 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — VIEW hộp hoá đơn điều chỉnh của phiếu trả: xem trước hoá đơn gốc, số giảm, rồi mới gửi. ADAPT open-pos@104b3075:react/src/features/einvoice/ReturnAdjustmentDialog.tsx. Tiền là số máy chủ tính, hiện số âm.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useAdjustment } from '../../controller/einvoice/useEinvoices';
import { failed, friendlyKey, running, type Adjustment, type EinvoiceApi } from '../../model/einvoice/api';
import { einvoiceHash } from '../../model/route';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, type Fmt } from '../../model/sale/money';
import { ReturnCard } from './DocCard';
import { EinvoicePaper } from './EinvoicePaper';
import { Log } from './EinvoiceSheet';
import { toneOf } from './EinvoicesPage';

const HINTS = ['waiting', 'no_original', 'not_required'];

export function AdjustmentSheet({ api, returnNo, onChanged, onClose, t, f }: { api: EinvoiceApi; returnNo: string; onChanged: () => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const e = useAdjustment(api, returnNo, onChanged), { x } = e;
  const err = e.error ? cashierError(e.error, [], t, f) : null, sent = x && !HINTS.includes(x.state) && x.state !== 'none';
  const footer = (
    <>
      {sent ? <Btn onClick={() => void e.showLog()}>{t('ei_log')}</Btn> : null}
      {x?.state === 'waiting' ? <Btn onClick={() => { location.hash = einvoiceHash(x.sale_id); }}>{t('ei_adjust_original')}</Btn> : null}
      <Btn onClick={onClose}>{t('o_close')}</Btn>
      {x?.can_send ? <Btn tone="primary" disabled={e.busy} onClick={() => void e.send()}>{t(failed(x.state) ? 'ei_adjust_retry' : 'ei_adjust_send')}</Btn> : null}
    </>
  );
  return (
    <Sheet open title={t('ei_adjust_title', { no: returnNo })} onClose={onClose} error={err && x ? [err.title, err.hint].filter(Boolean).join('. ') : null} footer={footer}>
      {x ? <Paper x={x} t={t} f={f}><ReturnCard api={api} returnNo={returnNo} t={t} f={f} />{x.invoice_no ? <EinvoicePaper key={x.invoice_no} api={api} saleId={x.sale_id} returnNo={returnNo} canMail={false} t={t} f={f} /> : null}<Log e={e} t={t} f={f} /></Paper>
        : err ? <State kind="error" error={{ message: err.title, hint: err.hint, code: err.code }} action={<Btn tone="primary" onClick={() => void e.reload()}>{t('retry')}</Btn>} /> : <State kind="loading" />}
    </Sheet>
  );
}

function Paper({ x, t, f, children }: { x: Adjustment; t: ShellT; f: Fmt; children: React.ReactNode }) {
  const key = x.message ? friendlyKey(x.code, x.message) : null, minus = (v: string) => (/^0(\.0*)?$/.test(v) ? '0' : `−${showMoney(v, f)}`), day = (d: string | null) => (d ? date(d, f) : '');
  return (
    <div className="ks-form ks-return" data-testid="adjustment" data-state={x.state}>
      <div>
        <Badge tone={toneOf(x.state)}>{t(`ei_state.${x.state}`)}</Badge> {x.invoice_no ? <b data-testid="adjustment-no">{t('ei_no_date', { no: x.invoice_no, date: day(x.invoice_date) })}</b> : null}
        {x.simulated ? <small>{t('ei_simulated')}</small> : null}
        {x.message ? <p className="ks-warn">{key ? t(key) : x.message}{key ? <small>{x.message}</small> : null}</p> : null}
        {running(x.state) ? <small>{t('ei_running')}</small> : null}
        {HINTS.includes(x.state) ? <p className="ks-warn">{t(`ei_adjust_hint.${x.state}`)}</p> : null}
        {x.book_closed && x.code !== 'BOOK_CLOSED' ? <p className="ks-warn" role="alert">{x.book_closed}</p> : null}
      </div>
      {x.original.invoice_no ? <p>{t('ei_adjust_for', { no: x.original.invoice_no, date: day(x.original.invoice_date), sale: x.sale_no })}</p> : null}
      {x.lines.length === 0 ? null : (
        <>
          <p>{t('ei_adjust_buyer', { name: x.buyer.name || t('walk_in') })}{x.buyer.tax_code ? `, ${t('ei_adjust_tax_code', { code: x.buyer.tax_code })}` : ''}<br />{t('ei_adjust_reason', { reason: x.reason })}</p>
          <div className="ks-lines">
            <table>
              <thead><tr><th>{t('item')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('ei_unit_price')}</th><th className="ks-num">{t('ei_net')}</th><th className="ks-num">{t('ei_vat')}</th><th className="ks-num">{t('amount')}</th></tr></thead>
              <tbody>
                {x.lines.map((l) => (
                  <tr key={l.line_key}><td>{l.name}<small>{l.unit}</small></td><td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.unit_price, f)}</td><td className="ks-num">{minus(l.net)}</td><td className="ks-num">{minus(l.tax)}</td><td className="ks-num">{minus(l.gross)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ks-due"><span>{t('ei_totals', { net: minus(x.totals.net), tax: minus(x.totals.tax) })}</span><b data-testid="adjustment-total">{minus(x.totals.gross)}</b></p>
        </>
      )}
      {children}
    </div>
  );
}
