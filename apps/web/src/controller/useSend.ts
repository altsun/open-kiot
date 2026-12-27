// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:38 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — CONTROLLER một lần gửi ghi tiền: ý định nằm trên đĩa TRƯỚC khi rời máy. Chưa rõ kết quả thì chỉ gửi lại được đúng khoá và nội dung đó, kể cả sau khi đóng hộp, tải lại trang hay đăng nhập lại (open-pos CollectOrderDebtDialog.tsx:26, collectionId).
import { useEffect, useRef, useState } from 'react';
import { openLocalStore, type LocalStore } from '../core-candidate/local-store';
import { newId } from '../model/http';
import { countSend, newIntent, provesNothingSaved, reviveIntent, type Intent } from '../model/intent';

let store: LocalStore | null = null;
const disk = () => (store ??= openLocalStore('open-kiot-tien', 'y-dinh'));
/** Bản trong bộ nhớ: trình duyệt không cho lưu thì đóng hộp mở lại vẫn còn ý định. */
const memory = new Map<string, unknown>();
const read = async (slot: string): Promise<unknown> => memory.get(slot) ?? (await disk().get(slot).catch(() => undefined));
const write = async (slot: string, i: Intent<unknown>) => { memory.set(slot, i); await disk().set(slot, i).catch(() => undefined); };
const drop = async (slot: string) => { memory.delete(slot); await disk().delete(slot).catch(() => undefined); };

/** `slot` = đơn vị + người + việc + chứng từ: mỗi chỗ chỉ một ý định dở. */
export function useSend<B, R = unknown>(slot: string, send: (body: B, key: string) => Promise<R>, onDone: (got: R, body: B) => void) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Đã gửi mà chưa biết kết quả: khoá ô nhập, chỉ còn Gửi lại. */
  const [held, setHeld] = useState<Intent<B> | null>(null);
  /** Có lần gửi chưa rõ đã quá hạn gửi lại: phải xem đơn trước khi thu tiếp. */
  const [expired, setExpired] = useState(false);
  const running = useRef(false);
  const load = async () => {
    const r = reviveIntent<B>(await read(slot), Date.now());
    if (r.expired) { setExpired(true); await drop(slot); }
    setHeld(r.intent);
    return r.intent;
  };
  useEffect(() => { void load().then(() => setReady(true)); }, [slot]); // eslint-disable-line react-hooks/exhaustive-deps -- đọc một lần cho mỗi chứng từ

  return {
    ready, busy, error, held, expired,
    /** Đang giữ ý định thì gửi lại đúng ý định đó, bỏ qua `body`. */
    async submit(body: B) {
      if (running.current || !ready) return;
      running.current = true;
      setBusy(true);
      setError(null);
      try {
        if (!held && await load()) return; // cửa sổ khác vừa gửi cho chứng từ này: hiện ý định đó, không tạo khoản mới
        const i = countSend(held ?? newIntent(body, { now: Date.now(), id: newId }));
        await write(slot, i);
        let got: R;
        try { got = await send(i.body, i.key); } catch (e) {
          const free = provesNothingSaved(e, i);
          if (free) await drop(slot);
          setHeld(free ? null : i);
          setError(e);
          return;
        }
        await drop(slot);
        setHeld(null); setExpired(false); // màn không đóng sau khi lưu (kệ kiểm kho) còn gửi lần khác
        onDone(got, i.body);
      } finally { running.current = false; setBusy(false); }
    },
  };
}
