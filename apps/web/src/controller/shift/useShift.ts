// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 03:28 AM Johnny Chu - Chu Hoàng Anh] CA-F7 — mở / chốt xong báo luôn ca mới cho màn bán.
// [2026-12-31 08:05 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — đơn mất mạng chưa gửi của ca: hiện, gửi bù ngay rồi tải lại số liệu, đọc lại đúng lúc chốt (POS-UIB-079, POS-UIB-080).
// [2026-12-27 12:58 PM Johnny Chu - Chu Hoàng Anh] L1-CA — CONTROLLER ca của một quầy: tải số liệu, mở ca, chốt ca, việc còn giữ trên máy. ADAPT open-pos@104b3075:react/src/features/shift/ShiftPage.tsx.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { newId, type KeyedCall } from '../../model/http';
import { cartScope } from '../../model/sale/cart';
import type { Identity } from '../../model/sale/api';
import { sum } from '../../model/sale/money';
import { stockApi } from '../../model/stock/api';
import { saleApi } from '../../model/sale/api';
import { shiftApi, type CloseBody, type ShiftReport, type ShiftSummary } from '../../model/shift/api';
import { useTabReturn } from '../shell/usePageTabs';
import { peekCart } from '../sale/useCart';
import { engineOf } from '../offline/useOffline';
import type { Owed } from '../../model/offline/queue';

/** Trên máy này: hoá đơn còn giữ (chuyển ca sau) và đơn đã gửi mà chưa rõ kết quả (tiền có thể đã nằm trong két). */
export interface OnMachine { held: number; unsure: number; unsureTotal: string }
const NOTHING: OnMachine = { held: 0, unsure: 0, unsureTotal: '0' }, NONE: Owed = { count: 0, total: '0' };

export function useShift(call: KeyedCall, quay: string, who: Identity | null, onChange?: (now: ShiftSummary | null) => void) {
  const api = useMemo(() => shiftApi(call), [call]);
  const [shift, setShift] = useState<ShiftSummary | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ShiftReport | null>(null);
  const [machine, setMachine] = useState(NOTHING);
  const [turn, setTurn] = useState(0);
  /** Một biểu mẫu = một khoá: mất mạng rồi bấm lại vẫn là một lần mở / một lần chốt. */
  const key = useRef(newId());
  const engine = engineOf(call), left = useSyncExternalStore(engine.subscribe, () => { const l = engine.view().left; return `${l.waiting}:${l.refused}:${l.total}`; });
  const [owed, setOwed] = useState(NONE), [sending, setSending] = useState(false), [login, setLogin] = useState(false);
  /** Trình duyệt không cho mở kho thì cũng không lập được đơn mất mạng nào. */
  const owedNow = useCallback((s: ShiftSummary | null): Promise<Owed> => (who && s ? engine.owed({ tenantId: who.tenantId, userId: who.userId, quay }, s.opened_at).catch(() => NONE) : Promise.resolve(NONE)), [engine, who, quay]);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  useTabReturn(reload);

  useEffect(() => {
    let off = false;
    setLoadError(null);
    api.current(quay).then(async (s) => { const o = await owedNow(s); if (!off) { setShift(s); setOwed(o); } }, (e: unknown) => { if (!off) setLoadError(e); });
    if (who) void peekCart(cartScope({ tenantId: who.tenantId, userId: who.userId, quay })).then((s) => {
      if (off) return;
      const unsure = s.tabs.filter((t) => t.attempt);
      setMachine({ held: s.tabs.filter((t) => t.lines.length > 0 && !t.attempt).length, unsure: unsure.length, unsureTotal: sum(unsure.map((t) => t.attempt!.body.expected_total)) });
    }, () => undefined);
    return () => { off = true; };
  }, [api, quay, who, turn, left, owedNow]); // đơn vừa gửi bù xong thì đã vào ca: lấy lại số liệu

  const run = async (work: () => Promise<ShiftSummary | null>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try { const now = await work(); key.current = newId(); setShift(now); onChange?.(now); return true; } catch (e) {
      setError(e);
      if ((e as { status?: number }).status === 409) reload(); // ca đã đổi ở nơi khác hoặc vừa có việc dở ⇒ lấy số mới
      return false;
    } finally { setBusy(false); }
  };
  return {
    shift, report, loadError, error, busy, reload, login, sending, machine: { ...machine, owed },
    /** Gửi bù ngay rồi tải lại số liệu ca. */
    async send() {
      if (!who || sending) return;
      setSending(true);
      try { await engine.settle({ tenantId: who.tenantId, userId: who.userId, quay }); } finally { setLogin(engine.view().login); setSending(false); reload(); }
    },
    open: (cash: string) => run(() => api.open(quay, cash, key.current)),
    close: (body: CloseBody) => run(async () => {
      const now = await owedNow(shift ?? null);
      if (now.count !== owed.count || now.total !== owed.total) throw { status: 409, code: 'OFFLINE_PENDING_CHANGED' }; // cửa sổ khác vừa bán hoặc vừa gửi: xem lại số rồi mới chốt
      setReport(await api.close(body, key.current)); return null;
    }),
    /** Tồn hiện tại ở kho của quầy, cho Excel tồn kho cuối ca. */
    stock: async () => {
      const kho = (await saleApi(call).counters()).find((c) => c.code === quay)?.kho ?? '';
      return { kho, rows: (await stockApi(call).at(kho, (report ?? shift)?.chi_nhanh ?? '')).rows };
    },
    /** Xem xong kết quả ⇒ mở ca mới. */
    done: () => setReport(null),
  };
}
export type ShiftState = ReturnType<typeof useShift>;
