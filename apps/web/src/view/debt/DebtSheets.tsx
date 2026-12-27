// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — VIEW hộp Thu nợ một đơn (ADAPT open-pos@104b3075:react/src/features/orders/CollectOrderDebtDialog.tsx) và hộp Sửa hình thức khoản đã thu (open-pos functions/ajax/class-tgs-pos-ajax-receipt-method.php).
import { useEffect, useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/debt/useSend';
import { debtApi, DEBT_METHODS, FIX_METHODS, readCollect, readFix, type CollectBody, type FixRow, type MethodAmount, type OriginPart } from '../../model/debt/api';
import type { KeyedCall } from '../../model/http';
import type { OrderDetail } from '../../model/orders/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';

interface Common { call: KeyedCall; /** Đơn vị và người đang đăng nhập. */ scope: string; onDone: () => void; onClose: () => void; t: ShellT; f: Fmt }
const failure = (s: { error: unknown; held: unknown; expired: boolean }, t: ShellT, f: Fmt) => { if (s.held) return t('dt_unsure'); if (!s.error) return s.expired ? t('dt_expired') : null; const e = cashierError(s.error, [], t, f); return [e.title, e.hint].filter(Boolean).join('. '); };

export function CollectSheet({ call, scope, order, onDone, onClose, t, f }: Common & { order: OrderDetail }) {
  const api = useMemo(() => debtApi(call), [call]);
  const s = useSend<CollectBody>(`${scope}:thu:${order.sale_id}`, api.collect, onDone);
  const [text, setText] = useState('');
  const [method, setMethod] = useState('');
  const [reference, setReference] = useState('');
  const [missing, setMissing] = useState(false);
  const { held } = s, was = held?.body.payments[0];
  useEffect(() => { if (was) { setText(showMoney(was.amount, f)); setMethod(was.method); setReference(was.reference ?? ''); } }, [was]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const got = readCollect(text, order.debt_remaining, f);
  const issue = held ? null : 'issue' in got ? t(`dt_${got.issue}`, { amount: showMoney(order.debt_remaining, f) }) : missing && !method ? t('dt_pick') : null;
  const submit = () => {
    if (held) { void s.submit(held.body); return; }
    if (!method) { setMissing(true); return; }
    if ('amount' in got) void s.submit({ quay: order.quay, partner_code: order.partner_code, sale_id: order.sale_id, payments: [{ method, amount: got.amount, ...(reference.trim() ? { reference: reference.trim() } : {}) }] });
  };
  return (
    <Sheet open title={t('dt_title', { no: order.sale_no })} onClose={held !== null ? onDone : onClose} error={issue ?? failure(s, t, f)}
      footer={<><Btn onClick={held !== null ? onDone : onClose}>{t('cancel')}</Btn><Btn type="submit" form="ks-collect" tone="primary" disabled={s.busy || !s.ready || (!held && 'issue' in got)}>{t(held ? 'dt_again' : 'dt_collect')}</Btn></>}>
      <form id="ks-collect" className="ks-form" data-testid="collect" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <small>{[order.partner_name, order.partner_phone].filter(Boolean).join(' · ')}</small>
        <p className="ks-due"><span>{t('dt_remaining')}</span><b data-testid="collect-remaining">{showMoney(order.debt_remaining, f)}</b></p>
        <label>{t('dt_amount')}<input autoFocus inputMode="numeric" autoComplete="off" value={text} disabled={held !== null} placeholder={showMoney(order.debt_remaining, f)} onChange={(e) => setText(e.target.value)}
          onBlur={() => { if (text.trim() && 'amount' in got) setText(showMoney(got.amount, f)); }} /></label>
        <div className="ks-chips" role="radiogroup" aria-label={t('dt_method')} aria-invalid={(missing && !method) || undefined}>
          {DEBT_METHODS.map((m) => <Btn key={m} role="radio" aria-checked={m === method} tone={m === method ? 'primary' : undefined} disabled={held !== null} onClick={() => setMethod(m)}>{t(`method.${m}`)}</Btn>)}
        </div>
        {method && method !== 'TM' ? <label>{t('dt_ref')}<input autoComplete="off" maxLength={100} value={reference} disabled={held !== null} onChange={(e) => setReference(e.target.value)} /></label> : null}
      </form>
    </Sheet>
  );
}

export function FixSheet({ call, scope, part, onDone, onClose, t, f }: Common & { part: OriginPart }) {
  const api = useMemo(() => debtApi(call), [call]);
  const s = useSend<{ lines: MethodAmount[]; reason: string }>(`${scope}:sua:${part.origin_id}`, (b, key) => api.fix(part.origin_id, b.lines, b.reason, key), onDone);
  const [rows, setRows] = useState<FixRow[]>(() => part.lines.map((l) => ({ method: l.method, text: showMoney(l.amount, f) })));
  const [reason, setReason] = useState('');
  const got = readFix(rows, part.total, f), free = FIX_METHODS.find((m) => !rows.some((r) => r.method === m));
  const set = (i: number, r: Partial<FixRow>) => setRows((x) => x.map((o, k) => (k === i ? { ...o, ...r } : o)));
  const { held } = s;
  useEffect(() => { if (held) { setRows(held.body.lines.map((l) => ({ method: l.method, text: showMoney(l.amount, f) }))); setReason(held.body.reason); } }, [held]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const why = got.issue && !held ? t(`fx_${got.issue}`, { amount: showMoney(got.left, f) }) : failure(s, t, f);
  return (
    <Sheet open title={t('fx_title')} onClose={held !== null ? onDone : onClose} error={why}
      footer={<><Btn onClick={held !== null ? onDone : onClose}>{t('cancel')}</Btn><Btn type="submit" form="ks-fix" tone="primary" disabled={s.busy || !s.ready || (!held && got.issue !== null)}>{t(held ? 'dt_again' : 'fx_save')}</Btn></>}>
      <form id="ks-fix" className="ks-form" data-testid="fix" onSubmit={(e) => { e.preventDefault(); if (held) void s.submit(held.body); else if (got.issue === null) void s.submit({ lines: got.lines, reason: reason.trim() }); }}>
        <p className="ks-due"><span>{t('fx_total')}</span><b>{showMoney(part.total, f)}</b></p>
        <small>{t('fx_hint')}</small>
        <fieldset className="ks-fix" disabled={held !== null}>
          {rows.map((r, i) => (
            <div key={i} className="ks-chips">
              <select aria-label={t('fx_method', { n: i + 1 })} value={r.method} onChange={(e) => set(i, { method: e.target.value })}>{FIX_METHODS.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}</select>
              <input aria-label={t('fx_amount', { n: i + 1 })} inputMode="numeric" autoComplete="off" value={r.text} onChange={(e) => set(i, { text: e.target.value })} />
              {rows.length > 1 ? <Btn aria-label={t('fx_drop', { n: i + 1 })} onClick={() => setRows((x) => x.filter((_o, k) => k !== i))}>×</Btn> : null}
            </div>
          ))}
          {free ? <Btn onClick={() => setRows((x) => [...x, { method: free, text: got.left.startsWith('-') || got.left === '0' ? '' : showMoney(got.left, f) }])}>{t('fx_add')}</Btn> : null}
          <label>{t('fx_reason')}<input autoComplete="off" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        </fieldset>
      </form>
    </Sheet>
  );
}
