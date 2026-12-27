// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:19 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — VIEW hộp hỏi lại trước một bước trên phiếu; một hộp một khoá nên bấm lại sau lỗi mạng không ghi hai lần.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/fund/useFund';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';

/** `reason`: nhãn ô lý do; `min`: số ký tự tối thiểu, bỏ trống = không bắt buộc. */
export interface Ask { title: string; text: string; yes: string; reason?: string; min?: number; danger?: boolean; run: (key: string, reason: string) => Promise<unknown> }

export function AskSheet({ ask, onDone, onClose, t, f }: { ask: Ask; onDone: () => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const [reason, setReason] = useState('');
  const [asked, setAsked] = useState(false);
  const { busy, error, send } = useSend(onDone);
  const short = reason.trim().length < (ask.min ?? 0), e = error ? cashierError(error, [], t, f) : null;
  return (
    <Sheet open title={`${ask.title}?`} onClose={onClose} error={e ? [e.title, e.hint].filter(Boolean).join('. ') : asked && short ? t('ck_reason_short', { n: ask.min ?? 0 }) : null}
      footer={<><Btn onClick={onClose}>{t('cancel')}</Btn><Btn type="submit" form="ks-ask" tone={ask.danger ? 'danger' : 'primary'} disabled={busy}>{t(busy ? 'ck_doing' : 'ck_yes', { what: ask.yes })}</Btn></>}>
      <form id="ks-ask" className="ks-form ks-text" onSubmit={(x) => { x.preventDefault(); setAsked(true); if (!short) void send((key) => ask.run(key, reason.trim())); }}>
        <p>{ask.text}</p>
        {ask.reason ? <label>{ask.reason}<input autoFocus maxLength={500} value={reason} onChange={(x) => setReason(x.target.value)} /></label> : null}
      </form>
    </Sheet>
  );
}
