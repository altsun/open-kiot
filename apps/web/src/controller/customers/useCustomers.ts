// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:42 PM Johnny Chu - Chu Hoàng Anh] L1-KH2 — CONTROLLER màn Khách hàng: chữ tìm và khách đang xem nằm trên địa chỉ; danh sách, lịch sử mua theo trang.
import { useEffect, useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { LIST_MAX, customersApi, type Customer, type CustomerOrders } from '../../model/customers/api';
import { customersHash, customersOf, isCustomersHash } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import type { PointAccount } from '../../model/sale/points';
import { useLoaded } from '../useLoaded';
import { useCounter } from '../sale/useCounter';

export function useCustomers(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => customersApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const at = customersOf(hash);
  const [text, setText] = useState(at.q);
  const [turn, setTurn] = useState(0);
  /** Cửa hàng cho sửa khách tại quầy; chưa đọc được ⇒ coi như tắt. */
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  useEffect(() => { saleApi(call).saleRule().then((r) => setCanEdit(r.customer_edit === true), () => undefined); }, [call]);
  const [page, setPage] = useState({ code: at.code, n: 1 });
  const go = (q: string, code: string) => location.replace(customersHash(q, code));
  useEffect(() => {
    if (text.trim() === at.q) return;
    const timer = setTimeout(() => { if (isCustomersHash(location.hash)) go(text.trim(), ''); }, 250);
    return () => clearTimeout(timer);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ chữ vừa gõ mới đổi địa chỉ; đã sang tab khác thì không kéo về
  const n = page.code === at.code ? page.n : 1;
  const list = useLoaded<Customer[]>(JSON.stringify([at.q, turn]), () => api.search(at.q, LIST_MAX));
  const history = useLoaded<CustomerOrders>(at.code ? JSON.stringify([at.code, n, turn]) : null, () => api.orders(at.code, n));
  const points = useLoaded<PointAccount>(at.code ? JSON.stringify([at.code, turn]) : null, () => api.points(at.code));
  return {
    ...counter, api, canEdit, editing, setEditing, text, setText, list, history: history.got, points: points.got && 'data' in points.got ? points.got.data : null, code: at.code, page: n,
    /** Địa chỉ của chỗ đang xem, để mở một đơn rồi bấm quay lại vẫn đúng khách. */
    pick: (c: Customer) => go(at.q, c.code),
    toPage: (x: number) => setPage({ code: at.code, n: x }),
    refresh: () => setTurn((x) => x + 1),
  };
}
export type Customers = ReturnType<typeof useCustomers>;
