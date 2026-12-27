// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:25 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — CONTROLLER màn Gửi thuế và hộp hoá đơn của một đơn. Hộp hỏi lại máy chủ tới khi phần chạy ngầm xong.
import { useEffect, useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import type { KeyedCall } from '../../model/http';
import { einvoiceApi, running, type Buyer, type Einvoice, type EinvoiceApi, type EinvoiceList, type EinvoiceLog, type Group, type Issuer } from '../../model/einvoice/api';
import { einvoiceOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export function useEinvoices(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => einvoiceApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const [range, setRange] = useState(() => { const d = todayIso(); return { from: d, to: d }; });
  const [group, setGroup] = useState<Group | null>(null);
  const [turn, setTurn] = useState(0);
  const list = useLoaded<EinvoiceList>(counter.quay ? JSON.stringify([range, turn]) : null, () => api.list(range.from, range.to));
  const refresh = () => setTurn((n) => n + 1);
  return {
    ...counter, api, range, setRange: (from: string, to: string) => { if (from && to) setRange({ from, to }); }, today: () => { const d = todayIso(); setRange({ from: d, to: d }); refresh(); },
    group, setGroup, list, openId: einvoiceOf(hash), refresh, canSetIssuer: Boolean(counter.who?.permissions?.includes('kiot:cau-hinh-sua')),
    setIssuer: async (i: Issuer, reason: string) => { await api.setIssuer(i, reason); refresh(); },
  };
}
export type Einvoices = ReturnType<typeof useEinvoices>;

const POLL_MS = 1_500, POLLS = 40;
export function useEinvoice(api: EinvoiceApi, saleId: string, onChanged: () => void) {
  const [x, setX] = useState<Einvoice | null>(null);
  const [log, setLog] = useState<EinvoiceLog[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(true);
  const [polls, setPolls] = useState(0);
  const run = async (f: () => Promise<Einvoice>) => {
    setBusy(true); setError(null); setLog(null);
    try { setX(await f()); setPolls(0); return true; } catch (e) { setError(e); return false; } finally { setBusy(false); }
  };
  useEffect(() => { void run(() => api.get(saleId)); }, [api, saleId]); // eslint-disable-line react-hooks/exhaustive-deps -- run không đổi theo dữ liệu
  const waiting = x !== null && running(x.state);
  useEffect(() => {
    if (!waiting || polls >= POLLS) return;
    let off = false;
    const t = setTimeout(() => {
      api.get(saleId).then((next) => { if (off) return; setX(next); setPolls((n) => n + 1); if (!running(next.state)) onChanged(); }, () => { if (!off) setPolls((n) => n + 1); }); // nuot-loi: mất mạng một nhịp thì hỏi lại nhịp sau
    }, POLL_MS);
    return () => { off = true; clearTimeout(t); };
  }, [waiting, polls, api, saleId]); // eslint-disable-line react-hooks/exhaustive-deps -- onChanged đổi mỗi lần vẽ
  return {
    x, log, error, busy, reload: () => run(() => api.get(saleId)),
    issue: async (b: Buyer, skip: string[]) => { if (busy) return; if (await run(() => api.issue(saleId, b, skip))) onChanged(); },
    retry: async () => { if (busy) return; if (await run(() => api.retry(saleId))) onChanged(); },
    showLog: async () => { try { setLog(await api.log(saleId)); } catch (e) { setError(e); } },
  };
}
export type EinvoiceForm = ReturnType<typeof useEinvoice>;
