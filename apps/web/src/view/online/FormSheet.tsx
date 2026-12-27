// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW phiếu lập tay và sửa đơn online: khách, nơi giao, phí ship, hàng chọn từ danh mục. Lập đơn không giữ hàng, không ghi sổ.
import { useState } from 'react';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useOnlineWrite } from '../../controller/online/useOnline';
import type { OnlineDetail, OnlineOrder } from '../../model/online/api';
import { addLine, bodyOf, emptyForm, formOf, formProblem, lineOf, patchOf, type OnlineForm } from '../../model/online/form';
import type { SaleApi } from '../../model/sale/api';
import type { FoundItem } from '../../model/sale/cart';
import { cashierError } from '../../model/sale/errors';
import { Finder } from '../stock/Finder';
import { topOnly } from '../top-only';
import type { OlProps } from './parts';

type Hit = FoundItem & { unit: string; qty: string };
export function FormSheet({ api, sale, quay, order, onDone, onClose, t, f }: OlProps & { sale: SaleApi; quay: string; order?: OnlineOrder; onDone: (d: OnlineDetail) => void; onClose: () => void }) {
  const [v, setV] = useState<OnlineForm>(() => (order ? formOf(order) : emptyForm())), w = useOnlineWrite(api, onDone);
  const problem = formProblem(v), patch = order && !problem ? patchOf(order, v) : null, still = patch !== null && !Object.keys(patch).length;
  const touched = v.phone !== '' || v.lines.length > 0, e = w.error ? cashierError(w.error, [], t, f) : null;
  const set = (k: 'name' | 'phone' | 'address' | 'note' | 'ship') => (ev: { target: { value: string } }) => setV((o) => ({ ...o, [k]: ev.target.value }));
  const find = async (q: string): Promise<Hit[]> => (await sale.search(quay, q, 20)).map((x) => ({ ...x, unit: x.units[0]?.unit ?? '', qty: x.qty_available }));
  const save = () => { if (!problem && !still) void (order ? w.run('update', { id: order.id, patch }) : w.run('create', { quay, ...bodyOf(v) })); };
  return (
    <Sheet open title={order ? t('ol_edit_title', { code: order.code }) : t('ol_create')} onClose={topOnly(onClose)} error={e ? [e.title, e.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={problem !== null || still || w.busy} title={still ? t('ol_no_change') : undefined} onClick={save}>{t(order ? 'ol_save' : 'ol_create')}</Btn></>}>
      <div className="ol-form">
        <small>{t(order ? 'ol_edit_hint' : 'ol_create_hint')}</small>
        <label className="bz-field">{t('ol_phone')}<input inputMode="tel" autoFocus value={v.phone} maxLength={20} onChange={set('phone')} /></label>
        <label className="bz-field">{t('ol_name')}<input value={v.name} maxLength={200} onChange={set('name')} /></label>
        <label className="bz-field">{t('ol_address')}<input value={v.address} maxLength={500} placeholder={t('ol_pickup')} onChange={set('address')} /></label>
        <label className="bz-field">{t('ol_note')}<input value={v.note} maxLength={1000} onChange={set('note')} /></label>
        <label className="bz-field">{t('ol_ship')}<input inputMode="numeric" value={v.ship} onChange={set('ship')} /></label>
        <Finder<Hit> scope={`don-online:${quay}`} find={find} exact={(x, q) => x.sku === q || x.barcodes.includes(q)} onPick={(x) => setV((o) => addLine(o, lineOf(x)))} t={t} f={f} />
        {v.lines.map((l) => (
          <div key={l.key} className="ol-line">
            <span>{l.item.name || l.item.sku} <small>{l.item.sku}</small></span>
            <input aria-label={t('ol_qty', { name: l.item.name || l.item.sku })} inputMode="decimal" value={l.qty} onChange={(ev) => setV((o) => ({ ...o, lines: o.lines.map((x) => (x.key === l.key ? { ...x, qty: ev.target.value.trim().replace(',', '.') } : x)) }))} /><small>{l.item.unit}</small>
            <Btn size="sm" aria-label={t('ol_remove', { name: l.item.name || l.item.sku })} onClick={() => setV((o) => ({ ...o, lines: o.lines.filter((x) => x.key !== l.key) }))}>×</Btn>
          </div>
        ))}
        {problem && (order || touched) ? <p className="ks-err" role="alert">{t(problem)}</p> : null}
      </div>
    </Sheet>
  );
}
