// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — VIEW hộp lập / sửa phiếu chuyển tiền. ADAPT open-pos@104b3075:react/src/features/quy/TransferForm.tsx trên Sheet của lõi.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/useSend';
import { sendNote } from '../send-note';
import type { Transfers } from '../../controller/fund/useTransfers';
import type { CodeName, Transfer, TransferBody, TransferForm } from '../../model/fund/transfer-api';
import { draftOf, optionLabel, startDraft, tillChoices, toBody, withFrom } from '../../model/fund/transfer';
import { cashierError } from '../../model/sale/errors';
import { readMoney, showMoney, type Fmt } from '../../model/sale/money';

interface Props { v: Transfers; onSaved: (x: Transfer, edited: boolean) => void; onClose: () => void; t: ShellT; f: Fmt }

export function TransferSheet(p: Props) {
  const { got } = p.v.form, { t, f } = p;
  if (got && 'data' in got) return <Form key={p.v.editRef ?? ''} s={got.data} {...p} />;
  const e = got ? cashierError(got.error, [], t, f) : null;
  return (
    <Sheet open title={t(p.v.editRef ? 'ct_edit_title' : 'ct_new_title')} onClose={p.onClose}>
      {e ? <State kind="error" error={{ message: t('ct_form_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={p.v.refresh}>{t('retry')}</Btn>} /> : <State kind="loading" title={t('ct_form_loading')} />}
    </Sheet>
  );
}

/** Phiếu sửa gửi kèm đúng bản đã xem. */
interface Sent { body: TransferBody; edit: { transfer_ref: string; version: number } | null }

function Form({ s, v, onSaved, onClose, t, f }: Props & { s: TransferForm }) {
  const editing = s.editing?.can_edit ? s.editing : null;
  const [d, setD] = useState(() => startDraft(s, v.quay ?? ''));
  const [text, setText] = useState(editing ? showMoney(editing.amount, f) : '');
  const [asked, setAsked] = useState(false);
  const [saved, setSaved] = useState(false);
  const x = useSend<Sent, Transfer>(`${v.scope}:chuyen-tien:${editing ? `${editing.transfer_ref}:${editing.version}` : `moi:${v.data?.chi_nhanh ?? ''}`}`, (b, key) => v.api.save(b.body, b.edit, key), (r, b) => { setSaved(true); onSaved(r, b.edit !== null); }), { held } = x;
  useEffect(() => { if (held) { setD(draftOf(held.body.body, s)); setText(showMoney(held.body.body.amount, f)); } }, [held]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const close = () => { onClose(); if (held) v.refresh(); };
  const ready = toBody({ ...d, amount: text.trim() === '' ? null : readMoney(text, f) }, s);
  const submit = () => {
    if (saved) return;
    if (held) { void x.submit(held.body); return; }
    setAsked(true);
    if ('body' in ready) void x.submit({ body: ready.body, edit: editing ? { transfer_ref: editing.transfer_ref, version: editing.version } : null });
  };
  const tills = tillChoices(d, s); // L3-CA-CHUYEN-TIEN
  const pick = (label: string, list: string, value: string, on: (x: string) => void, ph: string) => <label>{t(label)}<input list={list} autoComplete="off" value={value} placeholder={t(ph)} onChange={(x) => on(x.target.value)} /></label>;
  const choose = (label: string, value: string, list: CodeName[], on: (x: string) => void) => (
    <label>{t(label)}<select value={value} onChange={(x) => on(x.target.value)}>{list.some((r) => r.code === value) ? null : <option value={value}>{value}</option>}{list.map((r) => <option key={r.code} value={r.code}>{r.name ? optionLabel(r) : r.code}</option>)}</select></label>
  );
  const data = (id: string, list: CodeName[]) => <datalist id={id}>{list.map((x) => <option key={x.code} value={optionLabel(x)} />)}</datalist>;
  return (
    <Sheet open title={t(editing ? 'ct_edit_title' : 'ct_new_title')} onClose={close} error={sendNote(x, t, f) ?? (asked && 'issue' in ready ? t(ready.issue) : null)}
      footer={<><Btn onClick={close}>{t('cancel')}</Btn><Btn type="submit" form="ks-transfer" tone="primary" disabled={x.busy || !x.ready || saved}>{t(x.busy ? 'fund_saving' : held ? 'send_again' : editing ? 'ct_update_yes' : 'ct_save_yes')}</Btn></>}>
      <form id="ks-transfer" className="ks-form ks-text" autoComplete="off" onSubmit={(z) => { z.preventDefault(); submit(); }}>
       <fieldset className="ks-held" disabled={held !== null}>
        {v.editRef && !editing ? <p className="ks-warn" role="alert">{t('ct_locked')}</p> : null}
        {s.catalog_ready ? null : <p className="ks-warn" role="alert">{t('ct_no_catalog')}</p>}
        <div className="ks-two">
          <fieldset className="ks-side"><legend>{t('ct_side_from')}</legend>
            {pick('ct_from', 'ks-branches', d.from, (x) => setD(withFrom(d, s, x)), 'ct_branch_ph')}
            {pick('ct_from_bank', 'ks-banks', d.fromBank, (x) => setD({ ...d, fromBank: x }), 'ct_from_bank_ph')}
            {tills.length > 0 ? choose('ct_till', tills.some((x) => x.code === d.till) ? d.till : '', [{ code: '', name: '' }, ...tills], (x) => setD({ ...d, till: x })) : null}
          </fieldset>
          <fieldset className="ks-side"><legend>{t('ct_side_to')}</legend>
            {pick('ct_to', 'ks-branches', d.to, (x) => setD({ ...d, to: x }), 'ct_branch_ph')}
            {pick('ct_to_bank', 'ks-banks', d.toBank, (x) => setD({ ...d, toBank: x }), 'ct_bank_ph')}
          </fieldset>
          <div className="ks-side">
            <label>{t('ct_amount')}<input className="ks-num" inputMode="numeric" placeholder="0" value={text} onChange={(x) => setText(x.target.value)} onBlur={() => { const n = readMoney(text, f); if (n !== null) setText(showMoney(n, f)); }} /></label>
            <label>{t('ct_date')}<input value={date(editing?.transfer_date ?? s.defaults.date, f)} disabled title={t('ct_date_hint')} /></label>
            {choose('ct_shift', d.shift, s.shifts.map((x) => ({ code: x, name: '' })), (x) => setD({ ...d, shift: x }))}
          </div>
          <div className="ks-side">
            {choose('ct_reason', d.reason, s.reasons_payment, (x) => setD({ ...d, reason: x }))}
            {choose('ct_recv_reason', d.recvReason, s.reasons_receipt, (x) => setD({ ...d, recvReason: x }))}
            <label>{t('ct_no')}<input value={editing?.transfer_no ?? t('ct_no_auto')} disabled /></label>
          </div>
        </div>
        <label>{t('fund_note')}<input value={d.note} maxLength={500} placeholder={t('ct_note_ph')} onChange={(x) => setD({ ...d, note: x.target.value, noteTyped: true })} /></label>
       </fieldset>
        {data('ks-branches', s.branches)}{data('ks-banks', s.banks)}
      </form>
    </Sheet>
  );
}
