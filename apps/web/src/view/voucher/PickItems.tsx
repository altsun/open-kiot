// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — VIEW chọn nhiều mặt hàng: gõ mã / tên, bấm để thêm, bấm Bỏ để gỡ. Tên đọc lại từ danh mục của quầy.
import { useMemo, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import type { KeyedCall } from '../../model/http';
import { saleApi } from '../../model/sale/api';
import type { FoundItem } from '../../model/sale/cart';

export function PickItems({ call, quay, label, ids, onChange, disabled, t }: { call: KeyedCall; quay: string; label: string; ids: string[]; onChange: (ids: string[]) => void; disabled?: boolean; t: ShellT }) {
  const api = useMemo(() => saleApi(call), [call]), [text, setText] = useState(''), [q, setQ] = useState(''), [known, setKnown] = useState<Record<string, FoundItem>>({});
  const missing = ids.filter((id) => !known[id]), first = useLoaded<FoundItem[]>(missing.length ? JSON.stringify(['ten-hang', missing]) : null, () => api.itemsNow(quay, missing)), found = useLoaded<FoundItem[]>(q ? JSON.stringify(['tim-hang', quay, q]) : null, () => api.search(quay, q, 20));
  const names = { ...known, ...Object.fromEntries((first.got && 'data' in first.got ? first.got.data : []).map((x) => [x.item_id, x])) }, rows = found.got && 'data' in found.got ? found.got.data : null;
  const add = (x: FoundItem) => { setKnown((k) => ({ ...k, [x.item_id]: x })); if (!ids.includes(x.item_id)) onChange([...ids, x.item_id]); };
  return (
    <fieldset disabled={disabled}>
      <legend>{label}</legend>
      <ul aria-label={label}>{ids.map((id) => { const n = names[id] ? `${names[id].sku} · ${names[id].name}` : id; return <li key={id}>{n} <Btn size="sm" aria-label={t('va_item_drop', { name: n })} onClick={() => onChange(ids.filter((x) => x !== id))}>{t('va_drop')}</Btn></li>; })}</ul>
      <div className="ks-filters">
        <input type="search" aria-label={`${label}: ${t('va_item_find')}`} placeholder={t('va_item_find')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setQ(text.trim()); } }} />
        <Btn disabled={!text.trim()} onClick={() => setQ(text.trim())}>{t('va_find')}</Btn>
      </div>
      {found.got && 'error' in found.got ? <p role="alert">{t('va_find_failed')}</p> : null}
      {rows ? <ul aria-label={t('va_found')}>{rows.filter((x) => !ids.includes(x.item_id)).map((x) => <li key={x.item_id}><Btn size="sm" onClick={() => add(x)}>+ {x.sku} · {x.name}</Btn></li>)}{rows.length === 0 ? <li>{t('va_find_none')}</li> : null}</ul> : null}
    </fieldset>
  );
}
