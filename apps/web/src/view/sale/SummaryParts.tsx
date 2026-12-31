// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:29 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — ô ghi chú một dòng ở khối khách.
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — VIEW ghi chú tổng (ô ngắn + hộp mở rộng) và khối Tiền hàng / Chiết khấu / Tổng thu gọn được. ADAPT open-pos@104b3075:react/src/features/sale/parts/{SalePaymentSummary,SaleDialogs}.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import type { Quote } from '../../model/sale/api';
import { isLocked } from '../../model/sale/cart';
import { goodsAndDiscount, NOTE_MAX } from '../../model/sale/extras';
import { showMoney, sign, type Fmt } from '../../model/sale/money';
import { readShip } from '../../model/sale/ship';

export function NoteField({ s, t }: { s: Sale; t: ShellT }) {
  const note = s.tab.note ?? '', locked = isLocked(s.tab);
  const box = (label: string, rows: number, id?: string) => <textarea id={id} aria-label={label} rows={rows} maxLength={NOTE_MAX} readOnly={locked} placeholder={t('note_ph')} value={note} onChange={(e) => s.writeNote(e.target.value)} autoFocus={rows > 2} />;
  return (
    <div className="ks-field ks-note-total">
      <span>{t('note_total')} <Btn size="sm" title={t('note_expand_title')} onClick={() => s.setNoteOpen(true)}>{t('note_expand')}</Btn></span>
      {box(t('note_total'), 1)}
      <Sheet open={s.noteOpen} title={t('note_total')} onClose={() => s.setNoteOpen(false)} footer={<Btn tone="primary" onClick={() => s.setNoteOpen(false)}>{t('note_done')}</Btn>}>
        <div className="ks-field ks-note-total"><small>{t('note_desc')}</small>{box(t('note_big'), 10)}<small>{t('note_count', { n: note.length, max: NOTE_MAX })}</small></div>
      </Sheet>
    </div>
  );
}

/** Tiền ship thu hộ, chỉ khi cửa hàng bật. Để trống = shop trả ship hoặc không có ship. */
export function ShipField({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  if (!s.shipShown) return null;
  const v = s.tab.attempt?.body.ship_collect ?? s.ship;
  return (
    <label className="ks-field"><span>{t('ship_pays')}</span>
      <input inputMode="numeric" autoComplete="off" placeholder="0" readOnly={isLocked(s.tab)} value={sign(v) > 0 ? showMoney(v, f) : ''} onChange={(e) => s.writeShip(readShip(e.target.value))} />
      <small>{t('ship_hint')}</small>
    </label>
  );
}

/** `due`: số khách trả đã định dạng sẵn; `part`: voucher hãng trả một phần; `quote` trống khi giỏ trống hoặc chưa tính được. */
export function MoneySummary({ s, quote, due, part, show, stale, t }: { s: Sale; quote: Quote | undefined; due: string; part: boolean; show: (v: string | undefined) => string; stale: boolean; t: ShellT }) {
  const [mini, setMini] = useState(false);
  const m = quote && goodsAndDiscount(quote.lines);
  return (
    <>
      <Btn size="sm" className="ks-fold" aria-expanded={!mini} onClick={() => setMini((x) => !x)}>{t(mini ? 'sum_unfold' : 'sum_fold')}</Btn>
      <dl data-stale={stale || undefined}>
        {mini ? null : <>
          <div><dt>{t('sum_goods')}</dt><dd data-testid="sum-goods">{show(m?.goods)}</dd></div>
          <div><dt>{t('sum_discount')}</dt><dd data-testid="sum-discount">{m && sign(m.discount) > 0 ? '−' : ''}{show(m?.discount)}</dd></div>
          <div><dt>{t('sum_tax')}</dt><dd>{show(quote?.totals.tax)}</dd></div>
        </>}
        <div className="ks-total"><dt>{t(s.tab.exchange ? 'exchange_due' : part ? 'vc_customer_pays' : 'total')}</dt><dd data-testid="total">{due}</dd></div>
      </dl>
    </>
  );
}
