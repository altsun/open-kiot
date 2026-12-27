// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:50 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — VIEW nút hoá đơn điều chỉnh ở hộp trả hàng xong, theo trạng thái. ADAPT open-pos@104b3075:react/src/features/einvoice/TaxButtons.tsx:137 (ReturnTaxButtons).
import { useMemo } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Badge, Btn } from '@bizcity/web-shell/ui-kit';
import { useAdjustment } from '../../controller/einvoice/useEinvoices';
import { einvoiceApi, returnTaxView } from '../../model/einvoice/api';
import type { KeyedCall } from '../../model/http';
import { adjustmentHash } from '../../model/route';

export function ReturnTax({ call, returnNo, t }: { call: KeyedCall; returnNo: string; t: ShellT }) {
  const api = useMemo(() => einvoiceApi(call), [call]), { x } = useAdjustment(api, returnNo, () => undefined);
  if (!x || !x.enabled) return null;
  const v = returnTaxView(x), label = t(`ei_rt.${v}`, { no: x.invoice_no });
  return v === 'no_original' || v === 'not_required' || v === 'waiting' ? <Badge tone={v === 'waiting' ? 'warning' : undefined}><span title={t(`ei_adjust_hint.${v}`)}>{label}</span></Badge>
    : <Btn tone={v === 'retry' ? 'danger' : undefined} onClick={() => { location.hash = adjustmentHash(returnNo); }}>{label}</Btn>;
}
