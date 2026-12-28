// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] P4-3 — CONTROLLER form nối Open Kế toán: nhận khoá API làm tham số một lần, không giữ trong trạng thái; gửi xong (được hay hỏng) là phải gõ lại.
import { useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { failureOf, formProblem, keepsSavedKey, ledgerApi, looksLikeKey, type ConnectFailure, type ConnectForm, type FormProblem, type LedgerState } from '../../model/ledger/connect';
import { saleApi } from '../../model/sale/api';
import { useLoaded } from '../useLoaded';

export const CONNECT_PERMISSION = 'kiot:cau-hinh-sua';

export function useLedgerConnect(call: KeyedCall, onSaved: () => void) {
  const api = useMemo(() => ledgerApi(call), [call]);
  const { got, busy: loading } = useLoaded('ledger', async () => { const [me, state] = await Promise.all([saleApi(call).me(), api.state()]); return { state, allowed: Boolean(me.permissions?.includes(CONNECT_PERMISSION)) }; });
  const loaded = got && 'data' in got ? got.data : null;
  const [after, setAfter] = useState<LedgerState | null>(null);
  const [typed, setTyped] = useState<Partial<ConnectForm>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [failure, setFailure] = useState<ConnectFailure | null>(null);
  const [switched, setSwitched] = useState<boolean | null>(null), [cashDiffError, setCashDiffError] = useState('');
  const state = after ?? loaded?.state ?? null;
  const form: ConnectForm = { base_url: typed.base_url ?? state?.base_url ?? '', remote_tenant: typed.remote_tenant ?? state?.remote_tenant ?? '' };

  const submit = async (key: string): Promise<void> => {
    if (!state || busy) return;
    const p = formProblem(state, form, key !== '');
    setProblem(p); setFailure(null);
    if (p === 'misplaced') setTyped({ base_url: looksLikeKey(form.base_url) ? '' : form.base_url, remote_tenant: looksLikeKey(form.remote_tenant) ? '' : form.remote_tenant }); // không để khoá nằm ở ô hiện chữ
    if (p) return;
    setBusy(true);
    try { setAfter(await api.connect(form, key)); setTyped({}); onSaved(); } catch (e) { setFailure(failureOf(e, key)); } finally { setBusy(false); }
  };
  // [2026-12-28 08:54 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET — công tắc gửi chênh lệch két; hiện theo trả lời của máy chủ, hỏng thì giữ nguyên và báo
  const setCashDiff = async (on: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true); setCashDiffError('');
    try { const s = await api.setCashDiff(on); setSwitched(s.cash_diff_journal); } catch (e) { setCashDiffError(failureOf(e, '').message || '?'); } finally { setBusy(false); }
  };
  return { cashDiff: switched ?? state?.cash_diff_journal ?? false, setCashDiff, cashDiffError, loading, loadError: got && 'error' in got ? got.error : null, state, allowed: loaded?.allowed ?? false, saved: after !== null && !busy && !failure && !problem,
    form, set: (x: Partial<ConnectForm>) => { setTyped((t) => ({ ...t, ...x })); }, keepsKey: state !== null && keepsSavedKey(state, form), busy, problem, failure, submit };
}
