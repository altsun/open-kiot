// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — VIEW hộp Ghi sổ quỹ và hộp Cài đặt sổ quỹ. ADAPT open-pos@104b3075:react/src/features/quy/CashFundPage.tsx (EntryDialog, SettingsDialog) trên Sheet của lõi.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { DateInput } from '@bizcity/web-shell/filter-kit';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import { useSend, type FundView } from '../../controller/fund/useFund';
import type { Fund } from '../../model/fund/api';
import { AMOUNT_PRESETS, addAmount, entryIssue, entryWarn } from '../../model/fund/rules';
import { cashierError } from '../../model/sale/errors';
import { readMoney, showMoney, type Fmt } from '../../model/sale/money';

interface Props { v: FundView; s: Fund; onDone: () => void; onClose: () => void; t: ShellT; f: Fmt }

export function EntrySheet({ v, s, onDone, onClose, t, f }: Props) {
  const [type, setType] = useState('company_float');
  const [text, setText] = useState('');
  const [day, setDay] = useState(s.today);
  const [note, setNote] = useState('');
  const [asked, setAsked] = useState(false);
  const { busy, error, send } = useSend(onDone);
  const amount = text.trim() === '' ? null : readMoney(text, f);
  const issue = entryIssue({ type, amount, date: day, today: s.today });
  const warn = entryWarn(type);
  const e = error ? cashierError(error, [], t, f) : null;
  const submit = () => { setAsked(true); if (!issue && amount) void send((key) => v.api.add(s.chi_nhanh, { entry_type: type, amount, entry_date: day, note: note.trim() }, key)); };
  return (
    <Sheet open title={t('fund_add')} onClose={onClose} error={e ? [e.title, e.hint].filter(Boolean).join('. ') : asked && issue ? t(issue, { amount: showMoney(amount ?? '0', f) }) : null}
      footer={<><Btn onClick={onClose}>{t('cancel')}</Btn><Btn type="submit" form="ks-entry" tone="primary" disabled={busy}>{t(busy ? 'fund_adding' : 'fund_add_yes')}</Btn></>}>
      <form id="ks-entry" className="ks-form ks-text" onSubmit={(x) => { x.preventDefault(); submit(); }}>
        <small>{t('fund_add_hint')}</small>
        <fieldset className="ks-kinds"><legend>{t('fund_kind')}</legend>
          {s.entry_types.map((k) => (
            <label key={k.key} data-on={k.key === type || undefined}><input type="radio" name="kind" checked={k.key === type} onChange={() => setType(k.key)} /> <b>{k.label}</b> <em data-tone={k.direction === 'out' ? 'bad' : 'good'}>{t(k.direction === 'out' ? 'fund_out' : 'fund_in')}</em>{k.hint ? <small>{k.hint}</small> : null}</label>
          ))}
        </fieldset>
        <label>{t('fund_amount')}<input autoFocus className="ks-num" inputMode="numeric" autoComplete="off" placeholder="0" value={text} onChange={(x) => setText(x.target.value)} onBlur={() => { if (amount !== null) setText(showMoney(amount, f)); }} /></label>
        <div className="ks-chips">{AMOUNT_PRESETS.map((p) => <Chip key={p} type="button" onClick={() => setText(showMoney(addAmount(amount, p), f))}>+{showMoney(String(Number(p) / 1000), f)}k</Chip>)}</div>
        <label>{t('fund_entry_date')}<DateInput value={day} max={s.today} today={s.today} onValueChange={setDay} /></label>
        <label>{t('fund_note')}<input value={note} maxLength={500} placeholder={t('fund_note_ph')} onChange={(x) => setNote(x.target.value)} /></label>
        {warn ? <p className="ks-warn">{t(warn)}</p> : null}
      </form>
    </Sheet>
  );
}

export function FundSettingsSheet({ v, s, onDone, onClose, t, f }: Props) {
  const [openDate, setOpenDate] = useState(s.settings.open_date);
  const [text, setText] = useState(showMoney(s.settings.alert_amount, f));
  const [days, setDays] = useState(String(s.settings.alert_days));
  const { busy, error, send } = useSend(onDone);
  const e = error ? cashierError(error, [], t, f) : null;
  const amount = readMoney(text, f), n = /^\d{1,2}$/.test(days) ? Number(days) : 0;
  const bad = !amount || !/[1-9]/.test(amount) ? 'fund_need_amount' : n < 1 || n > 60 ? 'fund_bad_days' : !openDate ? 'fund_bad_open' : null;
  return (
    <Sheet open title={t('fund_settings_title')} onClose={onClose} error={e ? [e.title, e.hint].filter(Boolean).join('. ') : bad ? t(bad) : null}
      footer={<><Btn onClick={onClose}>{t('cancel')}</Btn><Btn type="submit" form="ks-fund-set" tone="primary" disabled={busy || bad !== null}>{t(busy ? 'fund_saving' : 'fund_save')}</Btn></>}>
      <form id="ks-fund-set" className="ks-form ks-text" onSubmit={(x) => { x.preventDefault(); if (!bad && amount) void send((key) => v.api.settings(s.chi_nhanh, { open_date: openDate, alert_amount: amount, alert_days: n }, key)); }}>
        <small>{t('fund_settings_hint')}</small>
        <label>{t('fund_open_date')}<DateInput value={openDate} max={s.today} today={s.today} onValueChange={setOpenDate} /></label>
        <small>{t('fund_open_hint')}</small>
        <label>{t('fund_alert_amount')}<input className="ks-num" inputMode="numeric" autoComplete="off" value={text} onChange={(x) => setText(x.target.value)} onBlur={() => { if (amount !== null) setText(showMoney(amount, f)); }} /></label>
        <label>{t('fund_alert_days')}<input className="ks-num" type="number" min={1} max={60} value={days} onChange={(x) => setDays(x.target.value)} /></label>
      </form>
    </Sheet>
  );
}
