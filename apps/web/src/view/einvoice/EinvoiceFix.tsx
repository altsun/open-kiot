// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:08 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — VIEW xử lý số hoá đơn trong hộp hoá đơn: tra lại số, gắn số đã lập bên nhà cung cấp, sửa số hoặc ngày. ADAPT open-pos@104b3075:react/src/features/einvoice/TaxActionDialogs.tsx; mật khẩu chung thay bằng quyền và lý do.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { todayIso } from '@bizcity/web-shell/date-model';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { EinvoiceForm } from '../../controller/einvoice/useEinvoices';
import type { Amendment, Einvoice } from '../../model/einvoice/api';

const EMPTY: Amendment = { invoice_no: '', invoice_date: '', reason: '' };

export function EinvoiceFix({ e, x, t }: { e: EinvoiceForm; x: Einvoice; t: ShellT }) {
  const [open, setOpen] = useState<'attach' | 'amend' | null>(null), [v, setV] = useState(EMPTY);
  if (!x.can_lookup && !x.can_attach && !x.can_amend) return null;
  const toggle = (k: 'attach' | 'amend') => { setOpen(open === k ? null : k); setV(EMPTY); };
  const no = v.invoice_no.trim(), ready = !e.busy && (open === 'attach' ? no.length >= 3 : (no.length >= 3 || (no === '' && v.invoice_date !== '')) && v.reason.trim().length >= 3);
  const submit = () => { if (ready) void (open === 'attach' ? e.attach(no) : e.amend({ invoice_no: no, invoice_date: v.invoice_date, reason: v.reason.trim() })); };
  return (
    <section aria-label={t('ei_fix')}>
      <div className="ks-chips">
        {x.can_lookup ? <Btn size="sm" disabled={e.busy} onClick={() => void e.lookup()}>{t('ei_fix_lookup')}</Btn> : null}
        {x.can_attach ? <Btn size="sm" aria-pressed={open === 'attach'} onClick={() => toggle('attach')}>{t('ei_fix_attach')}</Btn> : null}
        {x.can_amend ? <Btn size="sm" aria-pressed={open === 'amend'} onClick={() => toggle('amend')}>{t('ei_fix_amend')}</Btn> : null}
      </div>
      {open ? (
        <form onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
          <p><small>{t(`ei_fix_${open}_hint`)}</small></p>
          <div className="ks-ei-buyer">
            <label>{t('ei_fix_no')}<input value={v.invoice_no} maxLength={40} autoComplete="off" autoFocus onChange={(ev) => setV({ ...v, invoice_no: ev.target.value })} /></label>
            {open === 'amend' ? <label>{t('ei_fix_date')}<input type="date" max={todayIso()} value={v.invoice_date} onChange={(ev) => setV({ ...v, invoice_date: ev.target.value })} /></label> : null}
            {open === 'amend' ? <label>{t('ei_fix_reason')}<input value={v.reason} maxLength={300} onChange={(ev) => setV({ ...v, reason: ev.target.value })} /></label> : null}
          </div>
          <p><Btn type="submit" tone="primary" disabled={!ready}>{t(open === 'attach' ? 'ei_fix_attach_do' : 'ei_fix_save')}</Btn></p>
        </form>
      ) : null}
    </section>
  );
}
