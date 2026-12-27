// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:19 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — VIEW hộp hỏi lại trước một bước trên phiếu; một hộp một khoá nên bấm lại sau lỗi mạng không ghi hai lần.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/useSend';
import { sendNote } from '../send-note';
import type { Fmt } from '../../model/sale/money';

/** `slot`: việc + chứng từ + bản đang xem; `data`: phần ghi chốt lúc bấm. `reason`: nhãn ô lý do; `min`: số ký tự tối thiểu, bỏ trống = không bắt buộc. */
export interface Ask<D = unknown> { slot: string; title: string; text: string; yes: string; reason?: string; min?: number; danger?: boolean; data?: D; run: (key: string, reason: string, data: D) => Promise<unknown> }
/** Giữ kiểu của phần ghi kèm trong lúc dựng câu hỏi. */
export const askWith = <D,>(a: Ask<D> & { data: D }): Ask => a as unknown as Ask;
interface Sent { reason: string; text: string; data: unknown }

/** `onDone` đọc lại phiếu; đóng hộp khi chưa rõ kết quả cũng đi đường đó, vì máy chủ có thể đã ghi. */
export function AskSheet({ ask, scope, onDone, onClose, t, f }: { ask: Ask; scope: string; onDone: () => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const [reason, setReason] = useState('');
  const [asked, setAsked] = useState(false);
  const x = useSend<Sent>(`${scope}:${ask.slot}`, (b, key) => ask.run(key, b.reason, b.data), onDone), { held } = x, close = held ? onDone : onClose;
  useEffect(() => { if (held) setReason(held.body.reason); }, [held]);
  const short = reason.trim().length < (ask.min ?? 0);
  const submit = () => { if (held) { void x.submit(held.body); return; } setAsked(true); if (!short) void x.submit({ reason: reason.trim(), text: ask.text, data: ask.data ?? null }); };
  return (
    <Sheet open title={`${ask.title}?`} onClose={close} error={sendNote(x, t, f) ?? (asked && short ? t('ck_reason_short', { n: ask.min ?? 0 }) : null)}
      footer={<><Btn onClick={close}>{t('cancel')}</Btn><Btn type="submit" form="ks-ask" tone={ask.danger ? 'danger' : 'primary'} disabled={x.busy || !x.ready}>{x.busy ? t('ck_doing') : held ? t('send_again') : t('ck_yes', { what: ask.yes })}</Btn></>}>
      <form id="ks-ask" className="ks-form ks-text" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p>{held?.body.text ?? ask.text}</p>
        {ask.reason ? <label>{ask.reason}<input autoFocus maxLength={500} value={reason} disabled={held !== null} onChange={(e) => setReason(e.target.value)} /></label> : null}
      </form>
    </Sheet>
  );
}
