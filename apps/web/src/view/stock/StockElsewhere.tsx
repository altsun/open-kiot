// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:06 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — VIEW số tồn bấm được: mở hộp Tồn cửa hàng cùng vùng. ADAPT open-pos@104b3075:react/src/features/stock/StockOthersDialog.tsx. Tự đủ để màn khác bọc quanh số tồn: tự tải lúc mở, tự đóng, trả con trỏ về nút.
import { useRef, useState, type ReactNode } from 'react';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { useSaleT } from '../../i18n/sale';
import type { KeyedCall } from '../../model/http';
import { loadNearby, type NearbyItem } from '../../model/stock/nearby';
import { Qty, Waiting } from './parts';

interface Props { call: KeyedCall; quay: string; item: NearbyItem; /** Số tồn đang hiện ở chỗ gọi. */ children: ReactNode }
export function StockElsewhere(p: Props) {
  const [open, setOpen] = useState(false), at = useRef<HTMLButtonElement>(null), { t } = useSaleT();
  return (
    <>
      <button ref={at} type="button" className="st-near" title={t('near_title')} aria-label={t('near_open', { sku: p.item.sku })} onClick={() => setOpen(true)}>{p.children}</button>
      {open ? <Box {...p} onClose={() => { setOpen(false); at.current?.focus(); }} /> : null}
    </>
  );
}
function Box({ call, quay, item, onClose }: Props & { onClose: () => void }) {
  const { t, f } = useSaleT(), r = useFresh(`${quay}|${item.item_id}`, () => loadNearby(call, quay, item.item_id)), d = r.data;
  return (
    <Sheet open title={t('near_title')} onClose={onClose} footer={<Btn onClick={onClose}>{t('st_close')}</Btn>}>
      <p><b>{item.sku}</b> · {item.name}{d?.region ? ` · ${t('near_region', { region: d.region })}` : ''}</p>
      {!d ? <Waiting error={r.error} title="near_failed" retry={r.again} t={t} f={f} /> : d.shops.length === 0 ? <State kind="empty" title={t('near_none')} /> : (
        <div className="st-table"><table aria-label={t('near_title')}>
          <thead><tr><th>{t('near_shop')}</th><th className="ks-num">{t('near_qty', { unit: item.unit })}</th></tr></thead>
          <tbody>{d.shops.map((s) => <tr key={s.chi_nhanh}><td><b>{s.chi_nhanh}</b> {s.name}</td><Qty v={s.qty} f={f} /></tr>)}</tbody>
        </table></div>
      )}
    </Sheet>
  );
}
