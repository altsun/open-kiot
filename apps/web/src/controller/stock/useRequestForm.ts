// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — CONTROLLER form đề nghị điều chuyển: danh mục, nạp phiếu để sửa (hỏi lại tồn hiện tại), lô còn tồn, một lần gửi giữ ý định. PORT open-pos@104b3075:react/src/features/khoChuyen/TransferRequestFormPage.tsx (loadEdit, FormBody).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Fmt } from '../../model/sale/money';
import { bodyOf, EMPTY_HEAD, fromRequest, problemOf, type Head, type ReqLine } from '../../model/stock/request';
import { requestApi, type RequestBody } from '../../model/stock/request-api';
import { useFresh } from '../useFresh';
import { useSend } from '../useSend';
import type { StockTransfers } from './useStockTransfers';
import { useUnsaved } from './useUnsaved';

/** Giữ cả đầu phiếu và các dòng đang thấy: mở lại phải hiện đúng đề nghị đã gửi đi. */
interface Kept { body: RequestBody; version: number; head: Head; lines: ReqLine[] }

export function useRequestForm(v: StockTransfers, of: string | null, onDone: (no: string) => void, f: Fmt) {
  const api = useMemo(() => requestApi(v.call), [v.call]), no = useRef('');
  const r = useFresh(`dn:${of}:${v.branch}`, async () => {
    const options = await api.options(v.branch);
    if (!of) return { options, version: 0, no: '', head: { ...EMPTY_HEAD, reason: options.reasons[0]?.code ?? '' }, lines: [] };
    const d = await api.get(of);
    return { options, version: d.version, no: d.request_no, ...fromRequest(d, options.receive, await api.byCodes(v.branch, d.lines.map((l) => l.sku)), f) };
  });
  /** null = chưa sửa gì so với lúc mở. */
  const [draft, setDraft] = useState<{ head: Head; lines: ReqLine[] } | null>(null);
  const s = useSend<Kept>(`${v.scope}:${of ? `dn-sua:${of}` : `dn:${v.branch ?? ''}`}`, (b, key) => (of ? api.update(of, b.version, b.body, key) : api.create(b.body, key)).then((d) => { no.current = d.request_no; }), () => onDone(no.current)), { held } = s;
  useEffect(() => { if (held) setDraft({ head: held.body.head, lines: held.body.lines }); }, [held]);
  const now = draft ?? r.data, head = now?.head ?? EMPTY_HEAD, lines = now?.lines ?? [], dirty = draft !== null && !held;
  useUnsaved(dirty);
  const skus = [...new Set(lines.map((l) => l.sku))].sort(), kho = r.data?.options.kho ?? '';
  const lots = useFresh(kho && skus.length > 0 ? JSON.stringify(['dn-lo', kho, skus]) : null, () => api.lots(v.branch, kho, skus));
  // thêm hoặc bớt dòng thì hỏi lại lô: giữ lô đã biết để ô Lô không nháy
  const [seen, setSeen] = useState(lots.data);
  useEffect(() => { if (lots.data) setSeen(lots.data); }, [lots.data]);
  return {
    api, load: r, options: r.data?.options, no: r.data?.no ?? '', head, lines, dirty, send: s, problem: problemOf(head, lines, f), lots: lots.data ?? seen, lotsError: lots.error,
    set: (p: { head?: Head; lines?: ReqLine[] }) => { if (!held) setDraft({ head, lines, ...p }); },
    submit() { if (held) void s.submit(held.body); else if (r.data) void s.submit({ body: bodyOf(v.branch, head, lines, f), version: r.data.version, head, lines }); },
  };
}
export type RequestFormView = ReturnType<typeof useRequestForm>;
