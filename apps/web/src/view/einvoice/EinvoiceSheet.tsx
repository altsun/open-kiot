// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:29 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — VIEW hộp hoá đơn của một đơn: người mua, dòng gửi thuế, phát hành, gửi lại, nhật ký. ADAPT open-pos@104b3075:react/src/features/einvoice/EinvoiceDialog.tsx. Tiền trên hộp là số máy chủ tính.
import { useEffect, useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date, dateTime } from '@bizcity/web-shell/format';
import { Badge, Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { buyerProblem } from '@open-kiot/retail-kernel';
import { useEinvoice, type EinvoiceForm } from '../../controller/einvoice/useEinvoices';
import { docActions, friendlyKey, running, stateKey, youngSkus, type Buyer, type Einvoice, type EinvoiceApi } from '../../model/einvoice/api';
import { boxExits, PATIENCE_MS, type BoxExit } from '../../model/einvoice/after-pay-box';
import { errorCode } from '../../model/sale/attempt';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, sum, type Fmt } from '../../model/sale/money';
import { useTaxpayer } from '../../controller/einvoice/useTaxpayer';
import { BuyerForm } from './BuyerForm';
import { SaleCard } from './DocCard';
import { EinvoiceFix } from './EinvoiceFix';
import { EinvoicePaper } from './EinvoicePaper';
import { EinvoicePreview } from './EinvoicePreview';
import { toneOf } from './EinvoicesPage';

const FIELD = { taxCode: 'tax_code', name: 'name', address: 'address', email: 'email' } as const;

// [2026-12-27 08:38 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-STT — chế độ ngay sau thu tiền; lõi chưa có cách tắt nút ✕ riêng nên dùng `busy`
interface Props {
  api: EinvoiceApi; saleId: string; onChanged: () => void; onClose: () => void; t: ShellT; f: Fmt;
  /**
   * Mở ngay sau thu tiền: Esc, bấm ra ngoài và nút ✕ không đóng được, `onClose` không được gọi.
   * `onChanged` = máy chủ đã nhận, hoặc không còn gì để hỏi: in bill, đóng. `onTechFail` = lỗi kỹ thuật: in bill, đóng, nhắc gửi lại ở màn Gửi thuế.
   */
  afterPay?: { onTechFail: () => void };
}

export function EinvoiceSheet({ api, saleId, onChanged, onClose, afterPay, t, f }: Props) {
  const e = useEinvoice(api, saleId, onChanged), { x } = e;
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [skip, setSkip] = useState<ReadonlySet<string>>(new Set());
  const [bad, setBad] = useState<{ field: keyof Buyer; message: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // [2026-12-27 09:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — đơn có hàng dưới 24 tháng: lần đầu chỉ nhắc xem lại, bấm lần nữa mới gửi; sửa gì thì hỏi lại từ đầu
  const young = x ? youngSkus(x) : [], [warned, setWarned] = useState(false);
  useEffect(() => { setWarned(false); }, [x, buyer, skip, bad]);
  useEffect(() => { if (e.error && errorCode(e.error) === 'UNDER24_CONFIRM') setWarned(true); }, [e.error]); // mã vừa được khai sau lúc mở hộp
  const askYoung = () => { if (!young.length || warned) return false; setWarned(true); return true; };
  // máy chủ trả bản mới ⇒ ô điền theo bản đó (nhà cung cấp từ chối người mua thì bản đó chính là chữ đã gõ)
  useEffect(() => { if (x) { setBuyer(x.buyer); setSkip(new Set(x.lines.filter((l) => !l.send && l.lock === null).map((l) => l.line_key))); } }, [x]);
  useEffect(() => { if (bad) form.current?.querySelector<HTMLInputElement>(`[name="${bad.field}"]`)?.focus(); }, [bad]);
  const tax = useTaxpayer(api, buyer, setBuyer, t('ei_tax_failed'));
  const latest = useRef(buyer);
  latest.current = buyer;
  const submit = async () => {
    await tax.settled(); // vừa rời ô mã số thuế để bấm gửi: lấy tên và địa chỉ vừa tra ra
    const buyer = latest.current;
    if (!buyer) return;
    const p = buyerProblem({ taxCode: buyer.tax_code, name: buyer.name, address: buyer.address, email: buyer.email });
    setBad(p ? { field: FIELD[p.field], message: p.message } : null);
    if (!p && !askYoung()) void e.issue(buyer, [...skip], warned);
  };
  const [slow, setSlow] = useState(false);
  useEffect(() => { setSlow(false); if (!afterPay || !e.busy) return; const id = setTimeout(() => setSlow(true), PATIENCE_MS); return () => clearTimeout(id); }, [e.busy]); // eslint-disable-line react-hooks/exhaustive-deps -- afterPay là đối tượng mới mỗi lần vẽ
  const err = e.error ? cashierError(e.error, [], t, f) : null;
  const exits = afterPay ? boxExits({ x, error: e.error, busy: e.busy, slow }) : [];
  const can = new Set(x ? docActions(x) : []);
  const footer = afterPay ? <AfterPay exits={exits} x={x} reload={() => void e.reload()} send={() => void submit()} print={onChanged} fail={afterPay.onTechFail} t={t} /> : x ? (
    <>
      {can.has('log') ? <Btn onClick={() => void e.showLog()}>{t('ei_log')}</Btn> : null}
      <Btn onClick={onClose}>{t('o_close')}</Btn>
      {can.has('resend') ? <Btn tone={x.can_issue ? undefined : 'primary'} disabled={e.busy} onClick={() => { if (!askYoung()) void e.retry(); }}>{t(x.invoice_no ? 'ei_retry_tax' : 'ei_retry')}</Btn> : null}
      {x.can_issue ? <Btn tone="primary" disabled={e.busy} onClick={() => void submit()}>{t(x.issuer === 'accounting' ? 'ei_save_buyer' : 'ei_issue')}</Btn> : null}
    </>
  ) : <Btn onClick={onClose}>{t('o_close')}</Btn>;
  return (
    <Sheet open busy={afterPay ? true : undefined} title={x ? t(afterPay ? 'ei_after_title' : 'ei_title', { no: x.sale_no }) : t('ei_loading')} onClose={onClose} error={err && x ? [err.title, err.hint].filter(Boolean).join('. ') : null} footer={footer}>
      {!x || !buyer ? (err ? <State kind="error" error={{ message: err.title, hint: err.hint, code: err.code }} action={afterPay ? undefined : <Btn tone="primary" onClick={() => void e.reload()}>{t('retry')}</Btn>} /> : <State kind="loading" />) : (
        <div className="ks-form ks-return" data-testid="einvoice" data-state={x.state}>
          <Status x={x} t={t} f={f} />
          {afterPay ? null : <SaleCard no={x.sale_no} doc={x.doc} t={t} f={f} />}
          {exits.includes('fail') ? <p className="ks-warn" role="alert">{t('ei_after_fail')}</p> : null}
          <BuyerForm form={form} buyer={buyer} readOnly={!x.can_issue} bad={bad?.field ?? null} tax={tax} onChange={(k, v) => { setBuyer({ ...buyer, [k]: v }); setBad(null); }} onSubmit={() => void submit()} t={t} />
          {bad ? <p className="ks-warn" role="alert">{bad.message}</p> : null}
          {warned ? <p className="ks-warn" role="alert">{t(young.length ? 'ei_young_ask' : 'ei_young_again', { list: young.join(', ') })}</p> : null}
          <Lines x={x} skip={skip} onSkip={(k) => setSkip((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; })} t={t} f={f} />
          {x.can_issue ? <EinvoicePreview buyer={buyer} lines={sentLines(x, skip)} t={t} f={f} /> : null}
          {can.has('pdf') ? <EinvoicePaper key={x.invoice_no} api={api} saleId={saleId} canMail={can.has('email')} mail={x.mail} mailing={x.mailing} firstEmail={x.buyer.email} onMailed={() => void e.reload()} t={t} f={f} /> : null}
          <EinvoiceFix key={`${x.state}${x.invoice_no}${x.invoice_date}`} e={e} x={x} t={t} />
          <Log e={e} t={t} f={f} />
        </div>
      )}
    </Sheet>
  );
}

/** Nút của hộp ngay sau thu tiền: luôn có một lối ra, không có nút bỏ qua. */
function AfterPay({ exits, x, reload, send, print, fail, t }: { exits: BoxExit[]; x: Einvoice | null; reload: () => void; send: () => void; print: () => void; fail: () => void; t: ShellT }) {
  const has = (k: BoxExit) => exits.includes(k);
  return (
    <>
      {has('wait') ? <Btn disabled>{t('ei_after_wait')}</Btn> : null}
      {has('fail') && !x ? <Btn onClick={reload}>{t('retry')}</Btn> : null}
      {has('fail') || has('print') ? <Btn autoFocus tone={has('send') ? undefined : 'primary'} onClick={has('print') ? print : fail}>{t('ei_print_close')}</Btn> : null}
      {has('send') ? <Btn tone="primary" onClick={send}>{t(x?.issuer === 'accounting' ? 'ei_save_print' : 'ei_send_print')}</Btn> : null}
    </>
  );
}

function Status({ x, t, f }: { x: Einvoice; t: ShellT; f: Fmt }) {
  const key = x.message ? friendlyKey(x.code, x.message) : null;
  return (
    <div>
      <Badge tone={toneOf(x.state)}>{t(stateKey(x))}</Badge> {x.invoice_no ? <b data-testid="einvoice-no">{t('ei_no_date', { no: x.invoice_no, date: x.invoice_date ? date(x.invoice_date, f) : '' })}</b> : null}
      {x.simulated && x.issuer === 'kiot' ? <small>{t('ei_simulated')}</small> : null}
      {x.message ? <p className="ks-warn">{key ? t(key) : x.message}{key ? <small>{x.message}</small> : null}</p> : null}
      {running(x.state) ? <small>{t('ei_running')}</small> : null}
      {x.issuer === 'none' ? <small>{t('ei_issuer.none')}</small> : null}
      {x.book_closed && x.code !== 'BOOK_CLOSED' ? <p className="ks-warn" role="alert">{x.book_closed}</p> : null}
      {x.all_z ? <p className="ks-warn">{t('ei_all_z')}</p> : x.z_code ? <small>{t('ei_z_split', { z: x.z_code })}</small> : null}
    </div>
  );
}

/** Dòng sẽ lên hoá đơn theo lựa chọn đang có trên hộp. */
const isSent = (l: Einvoice['lines'][number], skip: ReadonlySet<string>) => (l.lock === null ? !skip.has(l.line_key) : l.send);
const sentLines = (x: Einvoice, skip: ReadonlySet<string>) => x.lines.filter((l) => isSent(l, skip));

function Lines({ x, skip, onSkip, t, f }: { x: Einvoice; skip: ReadonlySet<string>; onSkip: (key: string) => void; t: ShellT; f: Fmt }) {
  const on = (l: Einvoice['lines'][number]) => isSent(l, skip), sent = sentLines(x, skip), billZ = x.lines.filter((l) => l.lock === 'z');
  const total = x.can_issue ? { net: sum(sent.map((l) => l.net)), tax: sum(sent.map((l) => l.tax)), gross: sum(sent.map((l) => l.gross)) } : x.totals;
  const orphans = x.can_issue ? x.lines.filter((l) => l.parent_unknown) : [];
  return (
    <>
      {orphans.length ? <p className="ks-warn" role="note">{t('ei_orphan_warn', { list: orphans.map((l) => l.name).join(', ') })}</p> : null}
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('ei_send')}</th><th>{t('item')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('ei_unit_price')}</th><th className="ks-num">{t('ei_net')}</th><th className="ks-num">{t('ei_vat')}</th><th className="ks-num">{t('amount')}</th></tr></thead>
          <tbody>
            {x.lines.filter((l) => l.lock !== 'z').map((l) => (
              <tr key={l.line_key}>
                <td><input type="checkbox" checked={on(l)} disabled={l.lock !== null || !x.can_issue} title={l.lock ? t(`ei_lock.${l.lock}`) : undefined} aria-label={t('ei_send_line', { name: l.name })} onChange={() => onSkip(l.line_key)} /></td>
                <td>{l.name} {l.is_gift ? <em>{t('o_gift')}</em> : null}{l.under24 ? <em>{t('ei_young')}</em> : null}{l.parent_unknown ? <em>{t('ei_orphan')}</em> : null}<small>{l.sku} · {l.unit}</small></td>
                <td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.unit_price, f)}</td><td className="ks-num">{showMoney(l.net, f)}</td><td className="ks-num">{showMoney(l.tax, f)}</td><td className="ks-num">{showMoney(l.gross, f)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {x.can_issue && sent.length === 0 ? <p className="ks-warn">{t('ei_no_line')}</p> : null}
      <p className="ks-due"><span>{t('ei_totals', { net: showMoney(total.net, f), tax: showMoney(total.tax, f) })}</span><b data-testid="einvoice-total">{showMoney(total.gross, f)}</b></p>
      {billZ.length === 0 ? null : (
        <section className="ks-lines" aria-label={t('ei_bill_z', { z: x.z_code })}>
          <b>{t('ei_bill_z', { z: x.z_code })}</b>
          <table><tbody>{billZ.map((l) => <tr key={l.line_key}><td>{l.name}<small>{l.sku} · {l.unit}</small></td><td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.gross, f)}</td></tr>)}</tbody></table>
        </section>
      )}
    </>
  );
}

export function Log({ e, t, f }: { e: Pick<EinvoiceForm, 'log'>; t: ShellT; f: Fmt }) {
  if (!e.log) return null;
  return (
    <ul className="ks-ei-log" aria-label={t('ei_log')}>
      {e.log.map((l, i) => <li key={i}><small>{dateTime(l.created_at, f)} · {l.actor_name || t('ei_log_auto')}</small> {t(`ei_step.${l.step}`)}: {t(`ei_outcome.${l.outcome}`)} {l.message}</li>)}
    </ul>
  );
}
