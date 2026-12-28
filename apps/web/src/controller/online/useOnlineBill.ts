// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:08 AM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-BAN — CONTROLLER Hoàn tất, Thu tiền: màn bán nhận mã đơn online trên địa chỉ, đọc lại đơn và hàng ở máy chủ rồi mở hoá đơn điền sẵn. Theo open-pos react/src/features/online/OnlineOrdersPage.tsx (useComplete).
import { useEffect, useMemo, useState } from 'react';
import { onlineOpen } from '@open-kiot/retail-kernel';
import type { CustomersApi } from '../../model/customers/api';
import type { KeyedCall } from '../../model/http';
import { onlineApi } from '../../model/online/api';
import { openOnline, sellable, tabOfOnline } from '../../model/online/bill';
import { onlineFill } from '../../model/online/fill';
import { onlineBillOf, SALE_HASH } from '../../model/route';
import { saleApi } from '../../model/sale/api';
import { selectTab } from '../../model/sale/cart';
import type { SaleSource } from '../../model/sale/extras';
import { nextBuyer } from '../../model/sale/sell-next';
import type { CartHandle } from '../sale/useCart';

/** Vì sao không mở được hoá đơn cho đơn online. */
export type OnlineRefused = { kind: 'none' | 'full'; code: string } | { kind: 'closed'; code: string; status: string } | { kind: 'failed'; error: unknown };

export function useOnlineBill(call: KeyedCall, cart: CartHandle, quay: string | null, customers: CustomersApi, id: string | null) {
  const api = useMemo(() => onlineApi(call), [call]), sale = useMemo(() => saleApi(call), [call]);
  const [refused, setRefused] = useState<OnlineRefused | null>(null), [busy, setBusy] = useState(false);
  const { phase, current, apply } = cart;
  useEffect(() => {
    if (!id || !quay || phase !== 'ready') return;
    let off = false;
    const run = async (): Promise<OnlineRefused | null> => {
      const open = tabOfOnline(current(), id);
      if (open) { apply((s) => selectTab(s, open.id)); return null; } // kể cả hoá đơn đang chờ xác nhận: về đúng chỗ gửi lại, không lập lần hai
      const [o, sources] = await Promise.all([api.get(id), sale.sources()]);
      if (!onlineOpen(o.status)) return { kind: 'closed', code: o.code, status: o.status };
      const all = onlineFill(o, sources as (SaleSource & { kind: string })[]);
      const items = all ? await sale.itemsNow(quay, [...new Set(all.lines.map((l) => l.item_id))]) : [];
      const fill = all && sellable(o, all, items);
      if (!fill) return { kind: 'none', code: o.code };
      const { who } = await nextBuyer(fill.customer, (p) => customers.search(p, 20));
      if (off) return null;
      let full = false;
      apply((s, e) => { const next = openOnline(s, o.code, fill, who, items, e); full = next === null; return next ?? s; });
      return full ? { kind: 'full', code: o.code } : null;
    };
    setBusy(true); setRefused(null);
    run().catch((error: unknown): OnlineRefused => ({ kind: 'failed', error })).then((r) => {
      if (off) return;
      setBusy(false); setRefused(r);
      if (onlineBillOf(location.hash) === id) location.replace(SALE_HASH);
    });
    return () => { off = true; setBusy(false); };
  }, [id, quay, phase, api, sale, customers, current, apply]);
  return { busy, refused, dismiss: () => setRefused(null) };
}
export type OnlineBillState = ReturnType<typeof useOnlineBill>;
