// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:50 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — VIEW ô người mua của hộp hoá đơn, kèm tra mã số thuế: rời ô thì tự tra, tra ra thì điền và khoá tên công ty, địa chỉ. ADAPT open-pos@104b3075:react/src/features/einvoice/EinvoiceDialog.tsx:147-170, 270-292.
import type { RefObject } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { TaxpayerForm } from '../../controller/einvoice/useTaxpayer';
import { BUYER_FIELDS, type Buyer } from '../../model/einvoice/api';

const MAX: Record<keyof Buyer, number> = { tax_code: 20, name: 200, company: 300, address: 400, phone: 20, email: 200 };

export function BuyerForm({ form, buyer, readOnly, bad, tax, onChange, onSubmit, t }: { form: RefObject<HTMLFormElement>; buyer: Buyer; readOnly: boolean; bad: keyof Buyer | null; tax: TaxpayerForm; onChange: (k: keyof Buyer, v: string) => void; onSubmit: () => void; t: ShellT }) {
  return (
    <form ref={form} className="ks-ei-buyer" onSubmit={(ev) => { ev.preventDefault(); if (!readOnly) onSubmit(); }}>
      {BUYER_FIELDS.map((k) => (
        <label key={k}>{t(`ei_f.${k}`)}
          <input name={k} value={buyer[k]} maxLength={MAX[k]} readOnly={readOnly || tax.locked(k)} autoComplete="off" aria-invalid={bad === k || undefined} onBlur={k === 'tax_code' && !readOnly ? () => tax.lookup(false) : undefined} onChange={(ev) => onChange(k, ev.target.value)} />
          {k === 'tax_code' && tax.got?.message ? <small role="status">{tax.got.message}</small> : null}
        </label>
      ))}
      {readOnly ? null : <p><Btn size="sm" disabled={tax.busy || !/\d/.test(buyer.tax_code)} onClick={() => tax.lookup(true)}>{t(tax.busy ? 'ei_tax_finding' : 'ei_tax_find')}</Btn></p>}
      <button type="submit" hidden />
    </form>
  );
}
