// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:58 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — VIEW nút hoá đơn điện tử ở chi tiết đơn, theo trạng thái: chưa gửi, gửi lại, gửi lại cơ quan thuế, đã lên thuế. ADAPT open-pos@104b3075:react/src/features/einvoice/TaxButtons.tsx.
// [2026-12-28 01:41 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — Kế toán phát hành thì không có nút; đơn toàn dòng 0đ sang bill Z thì ghi không cần gửi; đang gửi hoặc đã lên thuế thì là nhãn kèm nút xem.
import { useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Badge, Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useEinvoice } from '../../controller/einvoice/useEinvoices';
import { docActions, einvoiceApi } from '../../model/einvoice/api';
import type { KeyedCall } from '../../model/http';
import { saleTaxOf } from '../../model/orders/list';
import type { Fmt } from '../../model/sale/money';
import { EinvoicePaper } from '../einvoice/EinvoicePaper';
import { EinvoiceSheet } from '../einvoice/EinvoiceSheet';

export function OrderTax({ call, saleId, t, f }: { call: KeyedCall; saleId: string; t: ShellT; f: Fmt }) {
  const api = useMemo(() => einvoiceApi(call), [call]);
  const { x, reload } = useEinvoice(api, saleId, () => undefined);
  const [open, setOpen] = useState(false), [pdf, setPdf] = useState(false); // [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT — đã có số thì xem PDF ngay từ đơn
  const v = x ? saleTaxOf(x) : 'hidden';
  if (!x || v === 'hidden') return null;
  const label = v === 'running' ? t('ei_state.queued') : t(`ot_${v}`, { no: x.invoice_no }), look = () => setOpen(true);
  return (
    <>
      {v === 'skipped' ? <Badge>{label}</Badge> : v === 'done' || v === 'running' ? <><Badge tone={v === 'done' ? 'success' : 'warning'}>{label}</Badge><Btn onClick={look}>{t('ot_view')}</Btn></>
        : <Btn tone={v === 'send' ? undefined : 'danger'} onClick={look}>{label}</Btn>}
      {docActions(x).includes('pdf') ? <Btn onClick={() => setPdf(true)}>{t('ot_pdf')}</Btn> : null}
      {pdf ? <Sheet open title={t('ot_pdf_title', { no: x.invoice_no })} onClose={() => setPdf(false)}><EinvoicePaper auto api={api} saleId={saleId} canMail={false} t={t} f={f} /></Sheet> : null}
      {open ? <EinvoiceSheet api={api} saleId={saleId} onChanged={() => void reload()} onClose={() => setOpen(false)} t={t} f={f} /> : null}
    </>
  );
}
