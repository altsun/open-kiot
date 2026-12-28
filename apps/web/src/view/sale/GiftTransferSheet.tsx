// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:17 PM Johnny Chu - Chu Hoàng Anh] L2-KHO-QUA-BAN — VIEW hộp Chuyển sang kho quà: thu ngân chuyển hàng từ kho bán sang kho quà của chi nhánh khi quà hết tồn. ADAPT open-pos@104b3075:react/src/features/promotions/GiftTransferDialog.tsx (kho do máy chủ chọn, số theo ĐVT nhỏ nhất).
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useGiftStock, useGiftTransfer } from '../../controller/sale/useGiftStock';
import type { KeyedCall } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { transferProblem } from '../../model/sale/gift-stock';
import { plainQty, readQty, showQty, type Fmt } from '../../model/sale/money';

export interface GiftTarget { item_id: string; sku: string; name: string; short: string }
export function GiftTransferSheet({ call, quay, target, onDone, onClose, t, f }: { call: KeyedCall; quay: string; target: GiftTarget; onDone: (said: string) => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const stock = useGiftStock(call, quay, [target.item_id]).data, item = stock?.items[0], unit = item?.unit ?? '';
  const [text, setText] = useState(() => plainQty(target.short, f)), [note, setNote] = useState(() => t('gs_note_default'));
  const send = useGiftTransfer(call, quay, (no, qty) => onDone(t('gs_done', { qty: showQty(qty, f), unit, sku: target.sku, no })));
  const qty = readQty(text, f), wrong = transferProblem(qty, item?.sale_qty), bad = send.error ? cashierError(send.error, [], t, f) : null;
  const submit = () => { if (!wrong && qty && item) void send.run(target.item_id, qty, note.trim()); };
  return (
    <Sheet open title={t('gs_title')} onClose={onClose} error={wrong ? t(wrong, { n: showQty(item?.sale_qty ?? '0', f) }) : bad ? [bad.title, bad.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={wrong !== null || !item || send.busy} onClick={submit}>{t('gs_title')}</Btn></>}>
      <form className="ks-form" data-testid="gift-transfer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <small>{t('gs_intro')}</small>
        <p><b>{target.sku}</b> · {target.name}</p>
        {stock && item ? <p>{t('gs_from', { kho: stock.sale_kho, n: showQty(item.sale_qty, f) })}<br />{t('gs_to', { kho: stock.gift_kho ?? '', n: showQty(item.gift_qty, f) })}</p> : null}
        <label>{t('gift_qty_label')}{unit ? ` (${unit})` : ''}<input autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>{t('note')}<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </form>
    </Sheet>
  );
}
