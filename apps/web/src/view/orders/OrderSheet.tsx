// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW chi tiết một đơn đã lưu và nút In lại bill. ADAPT open-pos@104b3075:react/src/features/orders/OrderDetailDialog.tsx.
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { topOnly } from '../top-only';
import { cashierOf } from '../../controller/print/useBill';
import type { Orders } from '../../controller/orders/useOrders';
import { stateOf, type OrderDetail } from '../../model/orders/api';
import { cannotReturn } from '../../model/returns/draft';
import { returnHash } from '../../model/route';
import { cashierError } from '../../model/sale/errors';
import { CollectSheet } from '../debt/DebtSheets';
import { MoneyRows } from '../debt/MoneyRows';
import { isWaiting } from '../../model/sale/qr';
import { showMoney, sign, type Fmt } from '../../model/sale/money';
import { DebtQr } from './DebtQr';
import { NoteEdit } from './NoteEdit';
import { OrderTax } from './OrderTax';
import { MoveToZ, OrderLines, OrderPromos, OrderShortGifts } from './OrderLines';

interface Props { o: Orders; onClose: () => void; t: ShellT; f: Fmt }

export function OrderSheet({ o, onClose, t, f }: Props) {
  const [moving, setMoving] = useState<{ line_key: string; name: string } | null>(null);
  /** Câu báo sau khi chuyển, chỉ của đơn đang mở. */
  const [moved, setMoved] = useState<{ sale: string; text: string } | null>(null);
  /** Mã QR phần còn nợ, của đơn nào. */
  const [debtQr, setDebtQr] = useState<string | null>(null);
  if (!o.openId) return null;
  const d = o.detail && 'data' in o.detail ? o.detail.data : null;
  if (d && o.collecting && o.canSell && sign(d.debt_remaining) > 0) return <CollectSheet call={o.call} scope={o.scope} order={d} onDone={o.reread} onClose={() => o.setCollecting(false)} t={t} f={f} />;
  if (d && debtQr === d.sale_id && sign(d.debt_remaining) > 0) return <DebtQr api={o.api} d={d} onCollect={() => { setDebtQr(null); o.setCollecting(true); }} onClose={() => setDebtQr(null)} t={t} f={f} />;
  const footer = <>{d ? <span className="ks-sum"><span>{t('sum')}</span><b>{showMoney(d.totals.total, f)}</b></span> : null}{d && stateOf(d) === 'completed' && o.who?.permissions?.includes('kiot:hoa-don-xem') ? <OrderTax key={d.sale_id} call={o.call} saleId={d.sale_id} t={t} f={f} /> : null}{d && o.canSell && sign(d.debt_remaining) > 0 && !isWaiting(d) ? <><Btn onClick={() => setDebtQr(d.sale_id)}>{t('ol_debt_qr')}</Btn><Btn onClick={() => o.setCollecting(true)}>{t('dt_open')}</Btn></> : null}{d && isWaiting(d) ? <Btn onClick={o.openQr}>{t('qr_open')}</Btn> : null}{d && !cannotReturn(d.sale_status) ? <Btn onClick={() => { location.hash = returnHash(d.sale_no, d.sale_id); }}>{t('returns')}</Btn> : null}<Btn disabled={!o.bill} onClick={o.reprint}>{t('reprint')}</Btn><Btn tone="primary" onClick={onClose}>{t('o_close')}</Btn></>;
  const endMove = (text?: string) => { setMoved(text && d ? { sale: d.sale_id, text } : null); setMoving(null); o.reread(); };
  return (
    <>
    <Sheet open title={d ? t('o_detail', { no: d.sale_no }) : t('o_detail_loading')} onClose={topOnly(onClose)} footer={footer}>
      {moved && moved.sale === o.openId ? <p role="status">{moved.text}</p> : null}
      {d ? <Detail o={o} d={d} onMove={setMoving} seller={cashierOf(d, o.who)} t={t} f={f} /> : o.detail && 'error' in o.detail ? <Failed error={o.detail.error} t={t} f={f} /> : <State kind="loading" />}
    </Sheet>
    {d && moving ? <MoveToZ o={o} saleId={d.sale_id} line={moving} onEnd={endMove} t={t} f={f} /> : null}
    </>
  );
}

function Failed({ error, t, f }: { error: unknown; t: ShellT; f: Fmt }) {
  const e = cashierError(error, [], t, f);
  const missing = (error as { status?: number }).status === 404;
  return <State kind="error" error={{ message: missing ? t('o_not_found') : e.title, hint: missing ? undefined : e.hint, code: e.code }} />;
}

function Detail({ o, d, onMove, seller, t, f }: { o: Orders; d: OrderDetail; onMove: (l: { line_key: string; name: string }) => void; seller?: string; t: ShellT; f: Fmt }) {
  const row = (label: string, value: ReactNode, big = false) => <p key={label} data-big={big || undefined}><span>{label}</span><b>{value}</b></p>;
  return (
    <div className="ks-form ks-result" data-testid="order-detail" data-sale-id={d.sale_id}>
      {stateOf(d) !== 'completed' ? row(t('o_state'), t(`state.${stateOf(d)}`)) : null}
      {d.void_reason ? row(t('o_void_reason'), d.void_reason) : null}
      {row(t('customer'), d.partner_name || t('walk_in'))}
      {d.partner_phone ? row(t('o_phone'), d.partner_phone) : null}
      {row(t('o_created'), dateTime(d.created_at, f))}
      {seller ? row(t('o_seller'), seller) : null}
      {d.source_name ? row(t('source'), d.source_name) : null}
      <NoteEdit key={d.sale_id} o={o} d={d} t={t} f={f} />
      <OrderLines d={d} onMove={o.canSell && stateOf(d) === 'completed' ? onMove : undefined} t={t} f={f} />
      <OrderPromos d={d} t={t} f={f} />
      <OrderShortGifts d={d} t={t} f={f} />
      {row(t('goods_and_tax'), `${showMoney(d.totals.before_tax, f)} / ${showMoney(d.totals.tax, f)}`)}
      {row(t('sum'), showMoney(d.totals.total, f), true)}
      {sign(d.offset) > 0 ? row(t('o_offset'), showMoney(d.offset, f)) : null}
      {d.vouchers?.used.map((u) => row(t('vc_paid', { code: u.code, name: u.name }), `${u.issuer === 'brand' ? '' : '−'}${showMoney(u.amount, f)}`))}
      {d.vouchers?.issued.map((v) => row(t('vc_next', { name: v.name }), v.code))}
      <MoneyRows d={d} call={o.call} scope={o.scope} canSell={o.canSell} onChanged={o.reread} t={t} f={f} />
      {sign(d.returned_total) > 0 ? row(t('o_returned'), `−${showMoney(d.returned_total, f)}`) : null}
      {isWaiting(d) ? row(t('o_qr_wait'), showMoney(d.qr!.amount, f)) : null}
    </div>
  );
}
