// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:52 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DMD — CONTROLLER duyệt phiếu tồn max: duyệt với số chốt, huỷ phiếu đã gửi, gắn mã hàng mới; một lần gửi giữ ý định, chưa rõ kết quả thì hiện lại đúng số đã chốt.
import { useEffect, useRef, useState } from 'react';
import type { Fmt } from '../../model/sale/money';
import type { FinalCell, MaxDoc } from '../../model/stock/max-api';
import { finalCells, reviewRows, type Typed } from '../../model/stock/max-review';
import { useFresh } from '../useFresh';
import { useSend } from '../useSend';
import { useMaxApi } from './useMax';
import type { StockView } from './useStock';

export type ReviewAct = 'approve' | 'drop' | 'link';
type Job = { typed: Typed; note: string } & ({ act: 'approve'; version: number; cells: FinalCell[] } | { act: 'drop' } | { act: 'link'; line_key: string; item_id: string });
export const useCanApprove = (v: StockView): boolean => { const api = useMaxApi(v); return useFresh(`${v.scope}:mx-duyet`, api.canApprove).data === true; };

export function useMaxReview(v: StockView, d: MaxDoc, onDone: (act: ReviewAct) => void, f: Fmt) {
  const api = useMaxApi(v), [typed, setTyped] = useState<Typed>({}), [note, setNote] = useState(''), [bad, setBad] = useState<{ bad: string; more: number } | null>(null), did = useRef<ReviewAct>('approve');
  const s = useSend<Job>(`${v.scope}:mx-duyet:${d.doc_ref}`, async (b, key) => {
    await (b.act === 'approve' ? api.approve(d.doc_ref, b.version, b.note, b.cells, key) : b.act === 'drop' ? api.cancel(d.doc_ref, key, b.note) : api.link(d.doc_ref, b.line_key, b.item_id, key));
    did.current = b.act;
  }, () => onDone(did.current)), { held } = s;
  useEffect(() => { if (held) { setTyped(held.body.typed); setNote(held.body.note); } }, [held]);
  const rows = reviewRows(d, typed, f), more = { typed, note: note.trim() };
  return {
    rows, note, setNote, bad, send: s,
    type(key: string, text: string) { setBad(null); setTyped((x) => ({ ...x, [key]: text })); },
    /** Mọi ô chốt đọc được thì mới hỏi duyệt. */
    ready(): boolean { const x = finalCells(rows, f); setBad('bad' in x ? x : null); return !('bad' in x); },
    approve() { const x = finalCells(rows, f); if ('cells' in x) void s.submit({ ...more, act: 'approve', version: d.version, cells: x.cells }); },
    drop() { void s.submit({ ...more, act: 'drop' }); },
    link(line_key: string, item_id: string) { void s.submit({ ...more, act: 'link', line_key, item_id }); },
    again() { if (held) void s.submit(held.body); },
  };
}
