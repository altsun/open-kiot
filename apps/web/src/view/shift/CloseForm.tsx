// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 08:05 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — còn đơn mất mạng chưa gửi thì gửi bù, hoặc ghi lý do mới chốt được.
// [2026-12-27 01:01 PM Johnny Chu - Chu Hoàng Anh] L1-CA — VIEW đếm két và chốt ca: tổng tự cộng theo mệnh giá, việc dở phải có lý do mới chốt được. ADAPT open-pos@104b3075:react/src/features/shift/ShiftPage.tsx (CashCountTable, CloseForm).
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { ShiftState } from '../../controller/shift/useShift';
import { abs, minus, showMoney, sign, type Fmt } from '../../model/sale/money';
import type { ShiftSummary } from '../../model/shift/api';
import { DENOMS, closeBody, countOf, type CountText } from '../../model/shift/count';

export function CloseForm({ x, s, alert, t, f }: { x: ShiftState; s: ShiftSummary; alert: ReactNode; t: ShellT; f: Fmt }) {
  const [text, setText] = useState<CountText>({ qty: {}, other: '' });
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  const c = countOf(text, f);
  const { machine } = x;
  const blocked = s.blockers.length > 0;
  const { owed } = machine, mustReason = blocked || machine.unsure > 0 || owed.count > 0;
  const diff = c.filled && !c.bad ? minus(c.total, s.expected_cash) : null;
  const d = diff === null ? null : sign(diff);
  const amount = diff === null ? '' : showMoney(abs(diff), f);
  const submit = () => {
    const no = c.bad ? 'shift_bad' : !c.filled ? 'shift_must_count' : owed.count > 0 && note.trim().length < 3 ? 'shift_owed_reason' : mustReason && !note.trim() ? 'shift_need_reason' : null;
    setMissing(no);
    if (!no) void x.close(closeBody(s, c, note, machine));
  };
  return (
    <form className="ks-shift-close" onChange={() => setMissing(null)} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {blocked ? (
        <div role="alert" className="ks-block" data-testid="shift-blockers">
          <b>{t('shift_blocked', { n: s.blockers.length })}</b>
          <ul>{s.blockers.map((b) => <li key={b.kind + b.ref}>{b.message}</li>)}</ul>
          <span>{t('shift_blocked_hint')}</span>
        </div>
      ) : null}
      {owed.count > 0 ? (
        <div role="alert" className="ks-block" data-testid="shift-owed">
          <b>{t('shift_owed', { n: owed.count, total: showMoney(owed.total, f) })}</b> <span>{t('shift_owed_hint')}{x.login ? ` ${t('off_login')}` : ''}</span>
          <div><Btn size="sm" disabled={x.sending || x.busy} onClick={() => void x.send()}>{t(x.sending ? 'off_sending' : 'shift_owed_send')}</Btn></div>
        </div>
      ) : null}
      {machine.unsure > 0 ? <div role="alert" className="ks-block" data-testid="shift-unsure">{t('shift_unsure', { n: machine.unsure, total: showMoney(machine.unsureTotal, f) })}</div> : null}
      {machine.held > 0 ? <div className="ks-carry" data-testid="shift-carry"><b>{t('shift_carry')}</b> {t('shift_held', { n: machine.held })}</div> : null}
      <table className="ks-count">
        <thead><tr><th>{t('shift_denom')}</th><th>{t('shift_sheets')}</th><th>{t('amount')}</th></tr></thead>
        <tbody>
          {DENOMS.map((n) => {
            const label = showMoney(String(n), f);
            const line = c.lines.find((l) => l.denom === n);
            return (
              <tr key={n}><td>{label}</td>
                <td><input inputMode="numeric" autoComplete="off" aria-label={t('shift_sheets_of', { denom: label })} value={text.qty[n] ?? ''} onChange={(e) => setText({ ...text, qty: { ...text.qty, [n]: e.target.value } })} /></td>
                <td>{line && !c.bad ? showMoney(String(n * line.qty), f) : ''}</td></tr>
            );
          })}
          <tr><td>{t('shift_other')}</td><td colSpan={2}><input inputMode="numeric" autoComplete="off" aria-label={t('shift_other')} value={text.other} onChange={(e) => setText({ ...text, other: e.target.value })} /></td></tr>
        </tbody>
        <tfoot><tr><td colSpan={2}>{t('shift_counted')}</td><td data-testid="shift-counted">{c.bad ? '…' : showMoney(c.total, f)}</td></tr></tfoot>
      </table>
      <p className="ks-diff" data-testid="shift-diff" data-sign={d ?? undefined}>{c.bad ? t('shift_bad') : d === null ? t('shift_uncounted') : d === 0 ? t('shift_match') : t(d < 0 ? 'shift_short' : 'shift_over', { amount })}</p>
      <label>{t(mustReason ? 'shift_reason' : 'shift_note')}<input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} /></label>
      {missing ? <p role="alert" className="ks-warn">{t(missing)}</p> : alert}
      <div><Btn type="submit" tone={mustReason ? 'danger' : 'primary'} disabled={x.busy}>{t(mustReason ? 'shift_force' : 'shift_close')}</Btn></div>
    </form>
  );
}
