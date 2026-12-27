// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:58 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — VIEW nút hoá đơn điện tử ở chi tiết đơn, theo trạng thái: chưa gửi, gửi lại, gửi lại cơ quan thuế, đã lên thuế. ADAPT open-pos@104b3075:react/src/features/einvoice/TaxButtons.tsx (chưa có PDF: máy chủ chưa trả tệp).
import { useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useEinvoice } from '../../controller/einvoice/useEinvoices';
import { einvoiceApi } from '../../model/einvoice/api';
import type { KeyedCall } from '../../model/http';
import type { Fmt } from '../../model/sale/money';
import { EinvoiceSheet } from '../einvoice/EinvoiceSheet';

export function OrderTax({ call, saleId, t, f }: { call: KeyedCall; saleId: string; t: ShellT; f: Fmt }) {
  const api = useMemo(() => einvoiceApi(call), [call]);
  const { x, reload } = useEinvoice(api, saleId, () => undefined);
  const [open, setOpen] = useState(false);
  if (!x || x.issuer === 'none') return null;
  const label = x.state === 'done' ? t('ot_done', { no: x.invoice_no }) : x.state === 'cqt_error' ? t('ot_cqt', { no: x.invoice_no }) : x.state === 'issue_error' ? t('ot_retry') : x.state === 'queued' || x.state === 'issued' ? t('ei_state.queued') : t('ot_send');
  return (
    <>
      <Btn tone={x.state === 'issue_error' || x.state === 'cqt_error' ? 'danger' : undefined} onClick={() => setOpen(true)}>{label}</Btn>
      {open ? <EinvoiceSheet api={api} saleId={saleId} onChanged={() => void reload()} onClose={() => setOpen(false)} t={t} f={f} /> : null}
    </>
  );
}
