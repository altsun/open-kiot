// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — VIEW voucher của khách ở màn bán: nhập mã, danh sách khách đang có, mã đang dùng hoặc không dùng được, dòng voucher dưới tổng tiền. ADAPT open-pos@104b3075:react/src/features/voucher/VoucherPanel.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { isLocked } from '../../model/sale/cart';
import { showMoney, type Fmt } from '../../model/sale/money';
import { addVoucher, codeOk, dropVoucher, MAX_VOUCHERS, voucherDay, vouchersOf, voucherValue, type VoucherUsed } from '../../model/sale/vouchers';

interface Props { s: Sale; t: ShellT; f: Fmt }
const label = (u: VoucherUsed, t: ShellT, f: Fmt) => t(u.issuer === 'brand' ? 'vc_line_brand' : 'vc_line_shop', { code: u.code, name: u.name, amount: showMoney(u.amount, f) });

export function VoucherPanel({ s, t, f }: Props) {
  const [text, setText] = useState('');
  const { tab, voucherQuote: q } = s, chosen = vouchersOf(tab), full = chosen.length >= MAX_VOUCHERS, locked = isLocked(tab);
  if (!tab.customer) return null; // voucher gắn khách, và giới hạn mỗi khách cũng đếm theo khách
  const add = (code: string) => { s.cart.apply((c) => addVoucher(c, tab.id, code)); setText(''); };
  const drop = (code: string) => <Btn size="sm" disabled={locked} aria-label={t('vc_drop', { code })} onClick={() => s.cart.apply((c) => dropVoucher(c, tab.id, code))}>{t('vc_remove')}</Btn>;
  return (
    <section className="ks-promo ks-vouchers" aria-label={t('vc_title')}>
      <header><b>{t('vc_title')}</b></header>
      <form onSubmit={(e) => { e.preventDefault(); if (!locked && !full && codeOk(text)) add(text); }}>
        <input aria-label={t('vc_code')} placeholder={t('vc_code_ph')} autoComplete="off" maxLength={64} value={text} disabled={locked || full} onChange={(e) => setText(e.target.value)} />
        <Btn type="submit" size="sm" disabled={locked || full || !codeOk(text)}>{t('vc_use')}</Btn>
      </form>
      {full ? <small>{t('vc_full', { n: MAX_VOUCHERS })}</small> : null}
      {chosen.map((code) => {
        const u = q?.used.find((x) => x.code === code), bad = q?.errors.find((x) => x.code === code);
        return <p key={code} data-testid="voucher-chosen" data-on data-bad={bad ? true : undefined}><span>{u ? label(u, t, f) : <b>{code}</b>}{bad ? <small role="alert" className="ks-owed">{bad.message}</small> : null}</span>{drop(code)}</p>;
      })}
      {q?.owned.filter((v) => !chosen.includes(v.code)).map((v) => (
        <p key={v.code} data-testid="voucher-owned"><span><b>{v.code}</b> · {v.name} · {voucherValue(v, t, f)} · {t(v.issuer === 'brand' ? 'vc_brand' : 'vc_shop')}{v.expires_on ? <small> · {t('vc_until', { date: voucherDay(v.expires_on) })}</small> : null}{v.message ? <small className="ks-owed">{v.message}</small> : null}</span>
          <Btn size="sm" disabled={locked || full || v.block !== ''} aria-label={t('vc_use_of', { code: v.code })} onClick={() => add(v.code)}>{t('vc_use')}</Btn></p>
      ))}
    </section>
  );
}

/** Dưới tổng tiền, luôn hiện kể cả khi khung khuyến mại đang gập: voucher đã trừ, và mã đã chọn mà đơn này không dùng được. */
export function VoucherLines({ s, t, f }: Props) {
  const q = s.voucherQuote;
  if (!vouchersOf(s.tab).length || !q || !(q.used.length + q.errors.length)) return null;
  return (
    <div className="ks-swap" data-testid="voucher-lines">
      {q.used.map((u) => <p key={u.code}><span>{label(u, t, f)}</span></p>)}
      {q.errors.map((e) => <small key={e.code} className="ks-warn" role="status">{e.message}</small>)}
    </div>
  );
}
