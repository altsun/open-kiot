// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 01:01 PM Johnny Chu - Chu Hoàng Anh] L1-CA — VIEW trang Ca bán (#/ca) và hộp Mở ca / Chốt ca trên màn bán: cùng một ShiftPanel. ADAPT open-pos@104b3075:react/src/features/shift/ShiftDialog.tsx.
import { useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Sheet } from '@bizcity/web-shell/ui-kit';
import { useCounter } from '../../controller/sale/useCounter';
import { useShift } from '../../controller/shift/useShift';
import { useSaleT } from '../../i18n/sale';
import type { KeyedCall } from '../../model/http';
import { saleApi, type Identity } from '../../model/sale/api';
import type { Fmt } from '../../model/sale/money';
import { reviewApi } from '../../model/offline-review/api';
import type { ShiftSummary } from '../../model/shift/api';
import { ClosedShifts } from '../offline-review/ClosedShifts';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { ShiftPanel } from './ShiftPanel';
import { PageHead } from '../shell/PageHead';

interface Props { call: KeyedCall; quay: string; who: Identity | null; counter: string; t: ShellT; f: Fmt }

export function ShiftPage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const c = useCounter(useMemo(() => saleApi(call), [call]), identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={c} here="shift" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {(quay) => <main className="ks-orders"><OnPage key={quay} call={call} quay={quay} who={c.who} counter={c.counterName ?? quay} t={t} f={f} /></main>}
    </CounterFrame>
  );
}

function OnPage({ call, quay, ...p }: Props) {
  const x = useShift(call, quay, p.who);
  return <><PageHead title={t0(x, p.t)} /><ShiftPanel x={x} {...p} /><PastShifts call={call} quay={quay} t={p.t} f={p.f} /></>;
}
// [2026-12-31 10:33 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — xem lại biên bản đã chốt và tiền của đơn mất mạng về sau; mở ra mới hỏi máy chủ
function PastShifts({ call, quay, t, f }: Pick<Props, 'call' | 'quay' | 't' | 'f'>) {
  const [open, setOpen] = useState(false), api = useMemo(() => reviewApi(call), [call]);
  return <details className="om-past" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>{t('om_past')}</summary>{open ? <ClosedShifts api={api} quay={quay} t={t} f={f} /> : null}</details>;
}
/** Vừa chốt xong vẫn là Chốt ca, để in phiếu. */
const t0 = (x: ReturnType<typeof useShift>, t: ShellT) => t(x.report || x.shift ? 'shift_close_title' : x.shift === null ? 'shift_open_title' : 'shift_screen');

export function ShiftSheet({ call, quay, onChange, onClose, ...p }: Props & { onChange: (now: ShiftSummary | null) => void; onClose: () => void }) {
  const x = useShift(call, quay, p.who, onChange);
  return <Sheet open title={t0(x, p.t)} onClose={onClose}><ShiftPanel x={x} {...p} onOpened={onClose} /></Sheet>;
}
