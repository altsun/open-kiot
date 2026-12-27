// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — CONTROLLER một lần gửi ghi tiền: một ý định giữ một khoá và đúng nội dung đã gửi cho tới khi máy chủ trả lời. Mất mạng thì chỉ được gửi lại, không sửa số (open-pos CollectOrderDebtDialog.tsx:26, collectionId).
import { useRef, useState } from 'react';
import { newId } from '../../model/http';

export function useSend<B>(send: (body: B, key: string) => Promise<unknown>, onDone: () => void) {
  const intent = useRef<{ key: string; body: B } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Đã gửi mà chưa biết kết quả: khoá ô nhập, chỉ còn Gửi lại. */
  const [unsure, setUnsure] = useState(false);
  const running = useRef(false);
  return {
    busy, error, unsure,
    async submit(body: B) {
      if (running.current) return;
      running.current = true;
      intent.current ??= { key: newId(), body };
      setBusy(true);
      setError(null);
      try { await send(intent.current.body, intent.current.key); onDone(); } catch (e) {
        const status = (e as { status?: number }).status ?? 0, refused = status >= 400 && status < 500;
        if (refused) intent.current = null; // máy chủ đã từ chối, chưa ghi gì: lần sau là ý định mới
        setUnsure(!refused);
        setError(e);
      } finally { running.current = false; setBusy(false); }
    },
  };
}
