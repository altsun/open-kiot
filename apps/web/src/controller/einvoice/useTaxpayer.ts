// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:50 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — CONTROLLER tra mã số thuế cho ô người mua. Bấm nút thì luôn tra lại; rời ô thì chỉ tra khi mã đã đổi, để không đè phần vừa sửa tay. Trả lời muộn của mã cũ bị bỏ.
import { useRef, useState } from 'react';
import { isPlaceholderBuyer, taxDigits } from '@open-kiot/retail-kernel';
import type { Buyer, EinvoiceApi, Taxpayer } from '../../model/einvoice/api';

/** Bấm gửi lúc đang tra thì đợi thêm tối đa ngần này; dịch vụ tra chậm không giữ chân thu ngân. */
const SEND_WAIT_MS = 2_000;

export function useTaxpayer(api: EinvoiceApi, buyer: Buyer | null, setBuyer: (f: (b: Buyer | null) => Buyer | null) => void, failed: string) {
  const [got, setGot] = useState<Taxpayer | null>(null), [busy, setBusy] = useState(false);
  const now = useRef('');
  now.current = taxDigits(buyer?.tax_code);
  const pending = useRef<Promise<void> | null>(null);
  const lookup = (force: boolean) => { const p = find(force).finally(() => { if (pending.current === p) pending.current = null; }); if (pending.current === null) pending.current = p; };
  const find = async (force: boolean) => {
    const code = now.current;
    if (!code || busy || (!force && got?.code === code)) return;
    setBusy(true);
    const r = await api.taxpayer(code).catch((): Taxpayer => ({ code, found: false, name: '', address: '', message: failed })); // nuot-loi: tra không được thì báo và gõ tay
    setBusy(false);
    if (now.current !== code) return;
    setGot(r);
    if (r.found) setBuyer((b) => b && { ...b, company: r.name || b.company, address: r.address || b.address, name: isPlaceholderBuyer(b.name) ? '' : b.name });
  };
  const hit = got?.found && got.code === now.current ? got : null;
  return { got: got?.code === now.current ? got : null, busy, lookup, settled: () => (pending.current ? Promise.race([pending.current, new Promise<void>((r) => { setTimeout(r, SEND_WAIT_MS); })]) : Promise.resolve()), locked: (k: keyof Buyer) => hit !== null && ((k === 'company' && hit.name !== '') || (k === 'address' && hit.address !== '')) };
}
export type TaxpayerForm = ReturnType<typeof useTaxpayer>;
