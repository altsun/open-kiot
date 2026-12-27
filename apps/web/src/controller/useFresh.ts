// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — CONTROLLER đọc dữ liệu và lấy mới theo lệnh: giữ số cũ trên màn trong lúc lấy mới, bỏ trả lời của lượt hỏi cũ, trả kết quả cho người gọi (kiểm kho phải có số mới rồi mới xuất tệp).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTabReturn } from './shell/usePageTabs';

interface State<T> { key: string; data: T | null; error: unknown; busy: boolean }
export function useFresh<T>(key: string | null, load: () => Promise<T>) {
  const [s, setS] = useState<State<T> | null>(null);
  const turn = useRef(0), last = useRef(load);
  last.current = load;
  const run = useCallback(async (): Promise<T> => {
    const n = ++turn.current, k = key ?? '';
    setS((x) => ({ key: k, data: x?.key === k ? x.data : null, error: null, busy: true }));
    try {
      const data = await last.current();
      if (n === turn.current) setS({ key: k, data, error: null, busy: false });
      return data;
    } catch (error) {
      if (n === turn.current) setS((x) => ({ key: k, data: x?.key === k ? x.data : null, error, busy: false }));
      throw error;
    }
  }, [key]);
  useEffect(() => {
    if (key === null) return;
    run().catch(() => { /* nuot-loi: lỗi đã nằm ở state.error */ });
    return () => { turn.current++; };
  }, [key, run]);
  useTabReturn(() => { if (key !== null) run().catch(() => { /* nuot-loi: lỗi đã nằm ở state.error */ }); });
  const now = s !== null && s.key === key ? s : null;
  return { data: now?.data ?? null, error: now?.error ?? null, busy: key !== null && (now?.busy ?? true), run,
    /** Lấy mới từ nút bấm: lỗi chỉ hiện trên màn. */
    again: () => { run().catch(() => { /* nuot-loi: lỗi đã nằm ở error */ }); } };
}
export type Fresh<T> = ReturnType<typeof useFresh<T>>;
