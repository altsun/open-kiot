// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:42 PM Johnny Chu - Chu Hoàng Anh] L1-KH2 — CONTROLLER đọc dữ liệu theo khoá, dùng chung cho các màn danh sách (tách từ useOrders).
import { useEffect, useState } from 'react';

export type Loaded<T> = { data: T } | { error: unknown } | null;

/** Trả lời của lượt hỏi cũ (đổi ngày, đổi quầy, đóng hộp) bị bỏ. */
export function useLoaded<T>(key: string | null, load: (stopped: () => boolean) => Promise<T>): { got: Loaded<T>; busy: boolean } {
  const [state, setState] = useState<{ key: string; got: NonNullable<Loaded<T>> } | null>(null);
  useEffect(() => {
    if (!key) return;
    let off = false;
    load(() => off).then((data) => { if (!off) setState({ key, got: { data } }); }, (error: unknown) => { if (!off) setState({ key, got: { error } }); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- key đã gồm mọi thứ load dùng
  const got = key && state?.key === key ? state.got : null;
  return { got, busy: key !== null && got === null };
}
