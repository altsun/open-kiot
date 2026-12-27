// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — CONTROLLER màn Đăng ký tồn max: danh sách phiếu, form soạn (gợi ý, nhập tệp, một lần gửi giữ ý định), việc trên phiếu nháp. PORT open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx.
import { useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../../model/http';
import type { Fmt } from '../../model/sale/money';
import { emptyNew, haveBody, haveRows, linesOf, mergeRows, newBody, newRows, rowOf, type HaveRow, type NewRow, type Problem } from '../../model/stock/max';
import { maxApi, type MaxBody, type MaxDoc, type MaxKind, type MaxStatus } from '../../model/stock/max-api';
import { useFresh } from '../useFresh';
import { useSend } from '../useSend';
import { useSettled, type StockView } from './useStock';
import { useUnsaved } from './useUnsaved';

export const useMaxApi = (v: StockView) => useMemo(() => maxApi(v.call), [v.call]);
export function useMaxList(v: StockView, kind: MaxKind) {
  const api = useMaxApi(v), [text, setText] = useState(''), [status, setStatus] = useState<'' | MaxStatus>(''), [page, setPage] = useState(1), q = useSettled(text, 250);
  const query = { kind, status, q, page }, r = useFresh(JSON.stringify(['mx', v.branch, query]), () => api.list(v.branch, query));
  return { r, text, status, setPage, setText: (x: string) => { setText(x); setPage(1); }, setStatus: (x: '' | MaxStatus) => { setStatus(x); setPage(1); }, /** Mọi trang của bộ lọc. */ all: () => api.all(v.branch, { ...query, q: text }) };
}

export interface Draft { title: string; note: string; have: HaveRow[]; fresh: NewRow[] }
interface Kept { body: MaxBody; version: number; draft: Draft }
/** `of` null = phiếu mới. */
export function useMaxForm(v: StockView, kind: MaxKind, of: string | null, onDone: (ref: string, sent: boolean) => void, f: Fmt) {
  const api = useMaxApi(v), got = useRef<{ ref: string; sent: boolean }>({ ref: '', sent: false }), first = useRef<Draft>({ title: '', note: '', have: [], fresh: [emptyNew(newId())] });
  const r = useFresh(`mx-form:${of}`, async (): Promise<{ doc: MaxDoc | null; draft: Draft }> => {
    if (!of) return { doc: null, draft: first.current };
    const doc = await api.get(of);
    return { doc, draft: { title: doc.title, note: doc.note, have: kind === 'existing' ? haveRows(doc, await api.byCodes(doc.chi_nhanh, doc.lines.map((l) => l.sku)), f) : [], fresh: kind === 'existing' ? [] : newRows(doc, f) } };
  });
  /** null = chưa sửa gì so với lúc mở. */
  const [draft, setDraft] = useState<Draft | null>(null), [problem, setProblem] = useState<Problem | null>(null), [asking, setAsking] = useState(false), [failed, setFailed] = useState<unknown>(null);
  const s = useSend<Kept>(`${v.scope}:${of ? `mx-sua:${of}` : `mx:${kind}:${v.branch ?? ''}`}`, (b, key) => (of ? api.update(of, b.version, b.body, key) : api.create(v.branch, kind, b.body, key)).then((d) => { got.current = { ref: d.doc_ref, sent: d.status !== 'draft' }; }), () => onDone(got.current.ref, got.current.sent)), { held } = s;
  // lần gửi chưa rõ kết quả: hiện đúng phiếu đã gửi, khoá sửa
  useEffect(() => { if (held) setDraft(held.body.draft); }, [held]);
  const now = draft ?? r.data?.draft ?? null, dirty = draft !== null && !held, edit = (go: (d: Draft) => Draft) => { if (held) return; setProblem(null); setDraft((d) => { const x = d ?? r.data?.draft; return x ? go(x) : d; }); };
  useUnsaved(dirty);
  return {
    api, load: r, doc: r.data?.doc ?? null, now, dirty, send: s, problem, asking, failed, edit,
    async suggest(): Promise<number | null> {
      setAsking(true); setFailed(null);
      try { const x = await api.suggest(v.branch); if (x.length) edit((d) => ({ ...d, have: mergeRows(d.have, x.map((i) => rowOf(i, { pin: true }))) })); return x.length; } catch (e) { setFailed(e); return null; } finally { setAsking(false); }
    },
    save(submit: boolean) {
      if (held) return void s.submit(held.body);
      if (!now) return;
      const b = kind === 'existing' ? haveBody(now.have, f) : newBody(now.fresh, r.data?.doc?.chi_nhanh ?? v.branch ?? '', f);
      if ('problem' in b) return setProblem(b.problem);
      setProblem(null);
      void s.submit({ body: { title: now.title.trim(), note: now.note.trim(), submit, lines: b.lines }, version: r.data?.doc?.version ?? 0, draft: now });
    },
  };
}
export type MaxForm = ReturnType<typeof useMaxForm>;

interface Job { act: 'send' | 'cancel'; version: number; body: MaxBody }
export function useMaxDoc(v: StockView, ref: string, onDone: (act: Job['act']) => void) {
  const api = useMaxApi(v), r = useFresh(`mx-xem:${ref}`, () => api.get(ref)), did = useRef<Job['act']>('send');
  const s = useSend<Job>(`${v.scope}:mx-viec:${ref}`, async (b, key) => { await (b.act === 'send' ? api.update(ref, b.version, b.body, key) : api.cancel(ref, key)); did.current = b.act; }, () => { onDone(did.current); r.again(); });
  return { r, send: s, run(act: Job['act']) { const d = r.data; if (d) void s.submit({ act, version: d.version, body: { title: d.title, note: d.note, submit: true, lines: linesOf(d) } }); }, again() { if (s.held) void s.submit(s.held.body); } };
}
