// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:25 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — CONTROLLER màn Gửi thuế và hộp hoá đơn của một đơn. Hộp hỏi lại máy chủ tới khi phần chạy ngầm xong.
import { useEffect, useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import type { KeyedCall } from '../../model/http';
import { einvoiceApi, running, type Adjustment, type Amendment, type Buyer, type Einvoice, type EinvoiceApi, type EinvoiceList, type EinvoiceLog, type Group } from '../../model/einvoice/api';
import { adjustmentOf, einvoiceOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export function useEinvoices(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => einvoiceApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const [range, setRange] = useState(() => { const d = todayIso(); return { from: d, to: d }; });
  const [group, setGroup] = useState<Group | null>(null);
  const [turn, setTurn] = useState(0);
  // [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT — ô tìm ở máy chủ, chờ ngừng gõ rồi mới hỏi
  const [text, setText] = useState(''), [q, setQ] = useState('');
  useEffect(() => { const w = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(w); }, [text]);
  const list = useLoaded<EinvoiceList>(counter.quay ? JSON.stringify([range, turn, q]) : null, () => api.list(range.from, range.to, q));
  const refresh = () => setTurn((n) => n + 1);
  return {
    ...counter, api, range, setRange: (from: string, to: string) => { if (from && to) setRange({ from, to }); }, today: () => { const d = todayIso(); setRange({ from: d, to: d }); refresh(); },
    group, setGroup, text, setText, q, list, openId: einvoiceOf(hash), openReturn: adjustmentOf(hash), refresh,
  };
}
export type Einvoices = ReturnType<typeof useEinvoices>;

const POLL_MS = 1_500, POLLS = 40;
/** Một tờ hoá đơn đang mở: đọc, hỏi lại khi còn chạy ngầm, nhật ký, và việc ghi (trả về bản mới). */
type Open = { state: Parameters<typeof running>[0]; mailing?: string };
const busyInvoice = (x: Open) => running(x.state) || Boolean(x.mailing);
function useOpenInvoice<T extends Open>(load: () => Promise<T>, loadLog: (x: T) => Promise<EinvoiceLog[]>, id: string, onChanged: () => void) {
  const [x, setX] = useState<T | null>(null);
  const [log, setLog] = useState<EinvoiceLog[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(true);
  const [polls, setPolls] = useState(0);
  const run = async (f: () => Promise<T>) => {
    setBusy(true); setError(null); setLog(null);
    try { setX(await f()); setPolls(0); return true; } catch (e) { setError(e); return false; } finally { setBusy(false); }
  };
  useEffect(() => { void run(load); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- run không đổi theo dữ liệu
  const waiting = x !== null && busyInvoice(x);
  useEffect(() => {
    if (!waiting || polls >= POLLS) return;
    let off = false;
    const t = setTimeout(() => {
      load().then((next) => { if (off) return; setX(next); setPolls((n) => n + 1); if (!busyInvoice(next)) onChanged(); }, () => { if (!off) setPolls((n) => n + 1); }); // nuot-loi: mất mạng một nhịp thì hỏi lại nhịp sau
    }, POLL_MS);
    return () => { off = true; clearTimeout(t); };
  }, [waiting, polls, id]); // eslint-disable-line react-hooks/exhaustive-deps -- load, onChanged đổi mỗi lần vẽ
  return {
    x, log, error, busy, reload: () => run(load), write: async (f: () => Promise<T>) => { if (busy) return; if (await run(f)) onChanged(); },
    showLog: async () => { if (!x) return; try { setLog(await loadLog(x)); } catch (e) { setError(e); } },
  };
}
export function useEinvoice(api: EinvoiceApi, saleId: string, onChanged: () => void) {
  const o = useOpenInvoice<Einvoice>(() => api.get(saleId), () => api.log(saleId), saleId, onChanged);
  return { ...o, issue: (b: Buyer, skip: string[], young: boolean) => o.write(() => api.issue(saleId, b, skip, young)), retry: () => o.write(() => api.retry(saleId)),
    lookup: () => o.write(() => api.lookup(saleId)), attach: (no: string) => o.write(() => api.attach(saleId, no)), amend: (a: Amendment) => o.write(() => api.amend(saleId, a)) };
}
export function useAdjustment(api: EinvoiceApi, returnNo: string, onChanged: () => void) {
  const o = useOpenInvoice<Adjustment>(() => api.adjustment(returnNo), (x) => api.log(x.sale_id, returnNo), returnNo, onChanged);
  return { ...o, send: () => o.write(() => api.adjust(returnNo)) };
}
export type EinvoiceForm = ReturnType<typeof useEinvoice>;
