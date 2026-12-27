// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:36 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — VIEW nút hoá đơn điện tử ở chi tiết đơn đã hoàn tất, theo trạng thái. ADAPT open-pos@104b3075:react/src/features/einvoice/TaxButtons.tsx:77 (SaleTaxButtons). Kế toán phát hành thì không có nút.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Badge, Btn } from '@bizcity/web-shell/ui-kit';
import { useEinvoice } from '../../controller/einvoice/useEinvoices';
import type { EinvoiceApi } from '../../model/einvoice/api';
import { saleTaxOf } from '../../model/orders/list';

export function SaleTax({ api, saleId, onOpen, t }: { api: EinvoiceApi; saleId: string; onOpen: () => void; t: ShellT }) {
  const { x } = useEinvoice(api, saleId, () => undefined);
  const v = x ? saleTaxOf(x) : 'hidden';
  if (!x || v === 'hidden') return null;
  const label = t(`ol_tax.${v}`, { no: x.invoice_no });
  if (v === 'done' || v === 'running') return <><Badge tone={v === 'done' ? 'success' : 'warning'}>{label}</Badge><Btn onClick={onOpen}>{t('ol_tax_view')}</Btn></>;
  if (v === 'skipped') return <Badge>{label}</Badge>;
  return <Btn tone={v === 'retry' ? 'danger' : undefined} onClick={onOpen}>{label}</Btn>;
}
