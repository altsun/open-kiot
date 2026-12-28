// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:18 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU-2 — VIEW màn Chính sách bán hàng ở tab ghim: thu ngân xem chương trình đang chạy mà không phải mở menu (open-pos@104b3075:react/src/features/sale/legacy/LegacyHeader.tsx:28). Nội dung là thẻ có sẵn của nhóm Báo cáo.
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { useReports } from '../../controller/report/useReport';
import { useSaleT } from '../../i18n/sale';
import type { Identity } from '../../model/sale/api';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import '../stock/stock.css';
import './report.css';
import { PoliciesTab } from './PoliciesTab';

export function PoliciesPage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const v = useReports(call, identity), w = useSaleT();
  return <CounterFrame c={v} here="policies" call={call} onSignedOut={onSignedOut} t={w.t} f={w.f}>{() => <main className="ks-orders st"><FilterKitStyles /><PoliciesTab v={v} w={w} /></main>}</CounterFrame>;
}
