// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — VIEW khối khách hàng ở chân màn bán: ô tìm (F4), khách mới theo SĐT, thông tin khách chỉ đọc. ADAPT open-pos@104b3075:react/src/features/sale/{parts/SaleCustomerBlock,legacy/LegacyCustomerSearch}.tsx.
//   Lịch sử mua, dư nợ, sửa khách chờ máy chủ có số liệu.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { isLocked } from '../../model/sale/cart';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';

export function CustomerBlock({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const { customer: box, tab } = s;
  const c = tab.customer;
  const locked = isLocked(tab) || Boolean(tab.exchange); // đơn đổi giữ khách của đơn gốc
  const field = (label: string, value: string) => <label className="ks-field"><span>{label}</span><input readOnly tabIndex={-1} value={value} /></label>;
  return (
    <div className="ks-customer">
      <div className="ks-search">
        <label className="ks-field"><span>{t('customer_label')}</span>
          <input ref={box.ref} type="text" role="combobox" aria-expanded={box.items !== null} aria-controls="ks-customers" autoComplete="off" spellCheck={false} disabled={locked} readOnly={Boolean(c)}
            placeholder={t('customer_ph')} title={c?.name} value={c ? c.phone || c.name : box.q} onChange={(e) => box.setQ(e.target.value)}
            onBlur={() => { if (!box.creating) box.close(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); if (!c) box.enter(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); box.move(1); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); box.move(-1); }
              else if (e.key === 'Escape') box.close();
            }} />
        </label>
        {(c || box.q) && !locked ? <button type="button" className="ks-x ks-customer-x" aria-label={t(c ? 'customer_drop' : 'customer_wipe')} title={t(c ? 'customer_drop' : 'customer_wipe')} onClick={c ? box.clear : box.reset}>×</button> : null}
        {box.error ? <p className="ks-warn" role="alert">{cashierError(box.error, [], t, f).title}</p> : null}
        {c && box.existed ? <p className="ks-warn" role="status">{t('customer_existed', { phone: box.existed.phone, name: box.existed.name, code: box.existed.code })}</p> : null}
        {!c && box.creating ? <NewCustomer s={s} t={t} /> : !c && box.items ? (
          <div className="ks-found ks-found-up" onMouseDown={(e) => e.preventDefault()}>
            <table id="ks-customers" role="listbox" aria-label={t('customers_found')}><tbody>
              {box.items.map((x, i) => (
                <tr key={x.code} role="option" aria-selected={i === box.cursor} onMouseEnter={() => box.setCursor(i)} onClick={() => box.choose(x)}><td>{x.phone || x.code}</td><td>{x.name}</td><td className="ks-num">{x.order_count > 0 ? t('customer_orders_n', { n: x.order_count }) : ''}</td></tr>
              ))}
              {box.items.length === 0 ? <tr><td className="ks-none">{t('customer_none')}</td></tr> : null}
            </tbody></table>
            <div className="ks-found-foot">
              <Btn size="sm" onClick={box.reset}>{t('walk_in')}</Btn>
              {box.canCreate ? <Btn size="sm" tone="primary" disabled={!box.phone} title={box.phone ? undefined : t('customer_need_phone')} onClick={box.startCreate}>{t('customer_new')}</Btn> : null}
            </div>
          </div>
        ) : null}
      </div>
      {field(t('customer_code'), c ? c.code ?? t('customer_is_new') : t('customer_walk_code'))}
      {field(t('customer_name'), c ? c.name : t('customer_walk_name'))}
    </div>
  );
}

function NewCustomer({ s, t }: { s: Sale; t: ShellT }) {
  const [name, setName] = useState('');
  return (
    <form className="ks-found ks-found-up ks-new-customer" onSubmit={(e) => { e.preventDefault(); void s.customer.create(name); }} onKeyDown={(e) => { if (e.key === 'Escape') s.customer.reset(); }}>
      <label className="ks-field"><span>{t('customer_new_name', { phone: s.customer.phone ?? '' })}</span><input autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>
      <Btn type="submit" size="sm" tone="primary" disabled={!name.trim() || s.customer.checking}>{t('customer_use_new')}</Btn>
    </form>
  );
}
