// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — VIEW hộp Thêm khách / Khách đã có / Sửa khách, dùng chung ở màn bán và màn Khách hàng. ADAPT open-pos@104b3075:react/src/features/customer/{AddCustomerDialog,EditCustomerDialog}.tsx.
import { useEffect, useRef } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useCustomerForm, type FormAsk, type FormDone } from '../../controller/customers/useCustomerForm';
import type { CustomersApi } from '../../model/customers/api';
import type { CustomerField } from '../../model/customers/form';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';

interface Props { api: CustomersApi; ask: FormAsk; canEdit: boolean; onDone: FormDone; onClose: () => void; t: ShellT; f: Fmt }

export function CustomerSheet({ api, ask, canEdit, onDone, onClose, t, f }: Props) {
  const x = useCustomerForm(api, ask, canEdit, onDone), { found } = x;
  const phone = found ? found.phone || found.code : '';
  const e = x.error ? cashierError(x.error, [], t, f) : null;
  const fields: CustomerField[] = [...(ask.edit ? [] : ['phone'] as const), 'name', ...(found || ask.need?.includes('email') ? ['email'] as const : []), 'address', 'tax_code', ...(ask.need?.includes('birthday') ? ['birthday'] as const : [])];
  const first = ask.need?.find((k) => k !== 'phone') ?? 'name';
  /** Hộp của lõi đặt con trỏ vào ô đầu; đã có SĐT thì ô cần gõ là tên. */
  const name = useRef<HTMLInputElement>(null);
  const typed = useRef(Boolean(x.values.phone));
  useEffect(() => { if (typed.current || ask.need) name.current?.focus(); }, []);
  const field = (k: CustomerField) => (
    <label key={k}>{t(`cf_${k}`)}{ask.need?.includes(k) && !x.values[k].trim() ? <em className="ks-need">{t('cf_need')}</em> : null}
      <input autoComplete="off" ref={k === first ? name : undefined} type={k === 'birthday' ? 'date' : undefined} inputMode={k === 'phone' ? 'tel' : k === 'tax_code' ? 'numeric' : k === 'email' ? 'email' : undefined}
        placeholder={k === 'phone' ? '0xxxxxxxxx' : k === 'tax_code' ? t('cf_tax_ph') : undefined} aria-invalid={x.badField === k || undefined} value={x.values[k]} disabled={x.busy} readOnly={k !== 'phone' && x.readOnly} onChange={(ev) => x.set(k, ev.target.value)} />
    </label>
  );
  return (
    <Sheet open title={t(ask.edit ? 'cf_edit' : found ? 'cf_found' : 'cf_add')} onClose={x.busy ? () => undefined : onClose}
      error={x.issue ? t(`cf_bad_${x.issue.issue}`) : e ? [e.title, e.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn disabled={x.busy} onClick={onClose}>{t('cancel')}</Btn>
        {found && canEdit && !ask.edit ? <Btn disabled={x.busy} onClick={x.pick}>{t('cf_pick_only')}</Btn> : null}
        <Btn type="submit" form="ks-customer-form" tone="primary" disabled={x.busy}>{t(x.busy ? 'cf_saving' : ask.edit ? 'save' : !found ? 'cf_save' : canEdit ? 'cf_save_pick' : 'cf_pick')}</Btn></>}>
      <form id="ks-customer-form" className="ks-form ks-text" data-testid="customer-form" noValidate onSubmit={(ev) => { ev.preventDefault(); void x.submit(); }}>
        <small>{t(ask.edit ? 'cf_edit_hint' : !found ? 'cf_add_hint' : canEdit ? 'cf_found_edit' : 'cf_found_view', { phone })}</small>
        {fields.map(field)}
      </form>
    </Sheet>
  );
}
