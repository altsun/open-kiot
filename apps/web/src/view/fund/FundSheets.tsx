// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — VIEW hộp Ghi sổ quỹ và hộp Cài đặt sổ quỹ. ADAPT open-pos@104b3075:react/src/features/quy/CashFundPage.tsx (EntryDialog, SettingsDialog) trên Sheet của lõi.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { DateInput } from '@bizcity/web-shell/filter-kit';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import type { FundView } from '../../controller/fund/useFund';
import { useSend } from '../../controller/useSend';
import { sendNote } from '../send-note';
import type { Fund, NewEntry } from '../../model/fund/api';
import { AMOUNT_PRESETS, addAmount, entryIssue, entryWarn } from '../../model/fund/rules';
import { readMoney, showMoney, type Fmt } from '../../model/sale/money';

type FundRules = Pick<Fund['settings'], 'open_date' | 'alert_amount' | 'alert_days'>;
interface Props { v: FundView; s: Fund; onDone: () => void; onClose: () => void; t: ShellT; f: Fmt }

export function EntrySheet({ v, s, onDone, onClose, t, f }: Props) {
  const [type, setType] = useState('company_float');
  const [text, setText] = useState('');
  const [day, setDay] = useState(s.today);
  const [note, setNote] = useState('');
  const [asked, setAsked] = useState(false);
  const x = useSend<NewEntry>(`${v.scope}:quy:${s.chi_nhanh}`, (b, key) => v.api.add(s.chi_nhanh, b, key), onDone), { held } = x;
  useEffect(() => { if (held) { const b = held.body; setType(b.entry_type); setText(showMoney(b.amount, f)); setDay(b.entry_date); setNote(b.note); } }, [held]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const amount = text.trim() === '' ? null : readMoney(text, f);
  const issue = entryIssue({ type, amount, date: day, today: s.today });
  const warn = entryWarn(type);
  const close = held ? onDone : onClose; // còn ý định dở thì đọc lại sổ: có thể khoản đó đã ghi
  const submit = () => { if (held) { void x.submit(held.body); return; } setAsked(true); if (!issue && amount) void x.submit({ entry_type: type, amount, entry_date: day, note: note.trim() }); };
  return (
    <Sheet open title={t('fund_add')} onClose={close} error={sendNote(x, t, f) ?? (asked && issue ? t(issue, { amount: showMoney(amount ?? '0', f) }) : null)}
      footer={<><Btn onClick={close}>{t('cancel')}</Btn><Btn type="submit" form="ks-entry" tone="primary" disabled={x.busy || !x.ready}>{t(x.busy ? 'fund_adding' : held ? 'send_again' : 'fund_add_yes')}</Btn></>}>
      <form id="ks-entry" className="ks-form ks-text" onSubmit={(z) => { z.preventDefault(); submit(); }}>
       <fieldset className="ks-held" disabled={held !== null}>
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
       </fieldset>
      </form>
    </Sheet>
  );
}

export function FundSettingsSheet({ v, s, onDone, onClose, t, f }: Props) {
  const [openDate, setOpenDate] = useState(s.settings.open_date);
  const [text, setText] = useState(showMoney(s.settings.alert_amount, f));
  const [days, setDays] = useState(String(s.settings.alert_days));
  const x = useSend<FundRules>(`${v.scope}:quy-cai-dat:${s.chi_nhanh}`, (b, key) => v.api.settings(s.chi_nhanh, b, key), onDone), { held } = x, close = held ? onDone : onClose;
  useEffect(() => { if (held) { const b = held.body; setOpenDate(b.open_date); setText(showMoney(b.alert_amount, f)); setDays(String(b.alert_days)); } }, [held]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const amount = readMoney(text, f), n = /^\d{1,2}$/.test(days) ? Number(days) : 0;
  const bad = !amount || !/[1-9]/.test(amount) ? 'fund_need_amount' : n < 1 || n > 60 ? 'fund_bad_days' : !openDate ? 'fund_bad_open' : null;
  return (
    <Sheet open title={t('fund_settings_title')} onClose={close} error={sendNote(x, t, f) ?? (bad ? t(bad) : null)}
      footer={<><Btn onClick={close}>{t('cancel')}</Btn><Btn type="submit" form="ks-fund-set" tone="primary" disabled={x.busy || !x.ready || (!held && bad !== null)}>{t(x.busy ? 'fund_saving' : held ? 'send_again' : 'fund_save')}</Btn></>}>
      <form id="ks-fund-set" className="ks-form ks-text" onSubmit={(z) => { z.preventDefault(); if (held) void x.submit(held.body); else if (!bad && amount) void x.submit({ open_date: openDate, alert_amount: amount, alert_days: n }); }}>
       <fieldset className="ks-held" disabled={held !== null}>
        <small>{t('fund_settings_hint')}</small>
        <label>{t('fund_open_date')}<DateInput value={openDate} max={s.today} today={s.today} onValueChange={setOpenDate} /></label>
        <small>{t('fund_open_hint')}</small>
        <label>{t('fund_alert_amount')}<input className="ks-num" inputMode="numeric" autoComplete="off" value={text} onChange={(x) => setText(x.target.value)} onBlur={() => { if (amount !== null) setText(showMoney(amount, f)); }} /></label>
        <label>{t('fund_alert_days')}<input className="ks-num" type="number" min={1} max={60} value={days} onChange={(x) => setDays(x.target.value)} /></label>
       </fieldset>
      </form>
    </Sheet>
  );
}
