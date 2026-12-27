// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW ô tìm mã hàng có danh sách gợi ý, dùng chung cho các màn kho; Enter lấy dòng đầu, máy quét gửi Enter trước khi có kết quả thì chờ đúng kết quả đó.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useFind } from '../../controller/stock/useStock';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import type { Found } from '../../model/stock/api';

export function Finder<T extends Found>({ find, scope, onPick, t, f }: { find: (q: string) => Promise<T[]>; /** Đổi thì hỏi lại (chi nhánh, kho). */ scope: string; onPick: (x: T) => void; t: ShellT; f: Fmt }) {
  const [text, setText] = useState('');
  /** Chữ lúc bấm Enter: kết quả của đúng chữ này về thì lấy dòng đầu. */
  const [want, setWant] = useState('');
  const { q, rows, error } = useFind(scope, text, find);
  const open = q !== '' && text.trim() !== '';
  const pick = (x: T) => { setText(''); setWant(''); onPick(x); };
  useEffect(() => { if (want !== '' && want === q && rows?.[0]) pick(rows[0]); }); // chạy mỗi lượt vẽ: pick là hàm mới từng lượt, want rỗng thì không làm gì
  return (
    <div className="st-find">
      <label className="bz-field">{t('st_find')}<input type="search" role="combobox" aria-expanded={open} aria-controls="st-found" autoComplete="off" placeholder={t('st_find_ph')} value={text} onChange={(e) => { setText(e.target.value); setWant(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setWant(text.trim()); } if (e.key === 'Escape') setText(''); }} /></label>
      {!open ? null : (
        <ul id="st-found" role="listbox" aria-label={t('st_found')}>
          {error ? <li>{cashierError(error, [], t, f).title}</li> : rows === null ? <li>{t('st_finding')}</li> : rows.length === 0 ? <li>{t('st_not_found')}</li> : null}
          {rows?.map((x) => <li key={x.item_id} role="option" aria-selected="false" onClick={() => pick(x)}><b>{x.name}</b><small>{t('st_found_line', { sku: x.sku, unit: x.unit, qty: showQty(x.qty, f) })}</small></li>)}
        </ul>
      )}
    </div>
  );
}
