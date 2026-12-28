// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:20 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — VIEW ghi chú của đơn đã lập, sửa được sau khi bán (OpenPOS tgs_pos_update_order_note). Mất trả lời thì chỉ gửi lại đúng ghi chú đó.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/useSend';
import type { Orders } from '../../controller/orders/useOrders';
import type { OrderDetail } from '../../model/orders/api';
import type { Fmt } from '../../model/sale/money';
import { sendNote } from '../send-note';

export function NoteEdit({ o, d, t, f }: { o: Orders; d: OrderDetail; t: ShellT; f: Fmt }) {
  const [text, setText] = useState<string | null>(null);
  const s = useSend(`${o.scope}:ghi-chu:${d.sale_id}`, (note: string, key) => o.api.setNote(d.sale_id, note, key), () => { setText(null); o.reread(); });
  const value = s.held?.body ?? text;
  if (value === null) return (
    <div className="ks-order-note">{d.note ? <><b>{t('o_note')}:</b> {d.note} </> : null}{o.canSell ? <Btn size="sm" onClick={() => setText(d.note ?? '')}>{t(d.note ? 'ol_note_edit' : 'ol_note_add')}</Btn> : null}</div>
  );
  const why = sendNote(s, t, f);
  return (
    <form className="ks-owe" onSubmit={(e) => { e.preventDefault(); void s.submit(value.trim()); }}>
      <label>{t('o_note')}<textarea autoFocus rows={2} maxLength={1000} value={value} disabled={s.busy || s.held !== null} onChange={(e) => setText(e.target.value)} /></label>
      {why ? <p className="ks-err" role="alert">{why}</p> : null}
      <div className="ks-chips">{s.held ? null : <Btn onClick={() => setText(null)}>{t('ol_note_cancel')}</Btn>}<Btn type="submit" tone="primary" disabled={!s.ready || s.busy || (!s.held && value.trim() === (d.note ?? ''))}>{t(s.held ? 'send_again' : 'ol_note_save')}</Btn></div>
    </form>
  );
}
