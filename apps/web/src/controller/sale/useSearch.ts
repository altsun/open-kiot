// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER tìm / quét. Gõ ⇒ bảng gợi ý (↑ ↓ di chuyển, Enter thêm dòng đang trỏ, bấm dòng để chọn nhiều mã — LegacyProductSearch.tsx của OpenPOS).
//   Enter khi bảng chưa kịp trả đúng chuỗi đang gõ (máy quét) ⇒ vào hàng đợi rồi xoá ô ngay: quét liền tay nhiều mã không mất mã nào, không thêm nhầm dòng của lần tìm trước.
import { useEffect, useRef, useState } from 'react';
import type { SaleApi } from '../../model/sale/api';
import type { FoundItem } from '../../model/sale/cart';

export type SearchNote = { kind: 'not-found'; q: string } | { kind: 'error'; error: unknown };
const LIMIT = 20;

export function useSearch(api: SaleApi, quay: string | null, onPick: (it: FoundItem) => void) {
  const [text, setTextState] = useState('');
  /** Kết quả kèm chuỗi đã hỏi: chỉ dùng khi đúng chuỗi đang gõ. */
  const [found, setFound] = useState<{ q: string; items: FoundItem[] } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [note, setNote] = useState<SearchNote | null>(null);
  const typed = useRef('');
  const queue = useRef<string[]>([]);
  const running = useRef(false);

  const q = text.trim();
  const items = found?.q === q && q ? found.items : null;
  const show = (r: { q: string; items: FoundItem[] } | null) => { setFound(r); setCursor(0); setPicked([]); };
  const setText = (v: string) => { typed.current = v; setTextState(v); setNote(null); };
  const clear = () => { setText(''); show(null); };
  /** Không thấy mã: trả chữ về ô để sửa, trừ khi thu ngân đã gõ hay quét tiếp. */
  const missed = (code: string) => { if (typed.current === '') { setText(code); show({ q: code, items: [] }); } setNote({ kind: 'not-found', q: code }); };

  useEffect(() => {
    if (!quay || !q || found?.q === q) return;
    let off = false;
    const timer = setTimeout(() => {
      api.search(quay, q, LIMIT).then((r) => { if (!off) show({ q, items: r }); }, (error: unknown) => { if (!off) setNote({ kind: 'error', error }); });
    }, 200);
    return () => { off = true; clearTimeout(timer); };
  }, [q, quay, api]); // eslint-disable-line react-hooks/exhaustive-deps -- found chỉ để khỏi hỏi lại danh sách vừa có

  async function drain() {
    if (running.current || !quay) return;
    running.current = true;
    while (queue.current.length) {
      const code = queue.current[0]!;
      setWaiting(queue.current.length);
      try {
        const r = await api.search(quay, code, LIMIT);
        const exact = r.filter((x) => x.exact);
        const hit = exact.length === 1 ? exact[0] : r.length === 1 ? r[0] : undefined;
        if (hit) { onPick(hit); setNote(null); } else if (r.length === 0) missed(code);
        else if (typed.current === '') { setText(code); show({ q: code, items: r }); }
      } catch (error) { setNote({ kind: 'error', error }); }
      queue.current.shift();
    }
    running.current = false;
    setWaiting(0);
  }

  const add = (list: FoundItem[], keepOpen = false) => { list.forEach(onPick); if (keepOpen) setPicked([]); else clear(); };
  const enter = () => {
    const it = items?.[cursor];
    if (it) return add([it]);
    if (!q) return;
    if (items) return setNote({ kind: 'not-found', q });
    clear();
    queue.current.push(q);
    void drain();
  };
  return {
    text, setText, items, cursor, setCursor, picked, waiting, note, enter, add, clear,
    close: () => show(null),
    move: (d: 1 | -1) => setCursor((c) => (items?.length ? (c + d + items.length) % items.length : 0)),
    togglePick: (id: string) => setPicked((x) => (x.includes(id) ? x.filter((v) => v !== id) : [...x, id])),
    addPicked: (keepOpen: boolean) => add((items ?? []).filter((x) => picked.includes(x.item_id)), keepOpen),
  };
}
