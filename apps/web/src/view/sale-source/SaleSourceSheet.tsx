// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — VIEW hộp thêm hoặc sửa một nguồn bán. Mã đã có thì khoá, vì đơn cũ lưu mã.
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { sourceBody, sourceForm, type shopSourcesApi, type ShopSource, type SourceForm, type SourceKind } from '../../model/settings/sale-sources';

interface Props { api: ReturnType<typeof shopSourcesApi>; row: ShopSource | null; onSaved: (name: string) => void; onClose: () => void; t: ShellT; f: Fmt }

export function SaleSourceSheet({ api, row, onSaved, onClose, t, f }: Props) {
  const [x, setX] = useState<SourceForm>(() => sourceForm(row)), [say, setSay] = useState(''), [busy, setBusy] = useState(false), set = (p: Partial<SourceForm>) => { setX((v) => ({ ...v, ...p })); setSay(''); };
  /** Khoá của lần lưu đang dở: mất trả lời rồi bấm lại thì máy chủ không báo trùng mã với chính nó. */
  const intent = useRef<{ of: string; key: string } | null>(null);
  const save = async () => {
    const r = sourceBody(x);
    if ('bad' in r) return setSay(t(`nb_bad.${r.bad}`));
    const of = JSON.stringify(r.body);
    if (intent.current?.of !== of) intent.current = { of, key: newId() };
    setBusy(true);
    try { await api.save(r.body, row === null, intent.current.key); onSaved(r.body.name); } catch (e) { const m = cashierError(e, [], t, f); setSay([m.title, m.hint].filter(Boolean).join('. ')); setBusy(false); }
  };
  return (
    <Sheet open title={row ? t('nb_edit', { name: row.name }) : t('nb_new')} onClose={onClose} footer={<><Btn onClick={onClose}>{t('va_close')}</Btn><Btn tone="primary" disabled={busy} onClick={() => void save()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form" onSubmit={(e) => { e.preventDefault(); if (!busy) void save(); }}>
        <label>{t('nb_code')}<input value={x.code} maxLength={32} disabled={row !== null} autoComplete="off" onChange={(e) => set({ code: e.target.value })} /></label>
        <label>{t('nb_name')}<input value={x.name} maxLength={100} autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></label>
        <label>{t('nb_kind')}<select value={x.kind} onChange={(e) => set({ kind: e.target.value as SourceKind })}>{(['offline', 'online'] as const).map((k) => <option key={k} value={k}>{t(`nb_kind.${k}`)}</option>)}</select></label>
        <label>{t(row ? 'nb_order' : 'nb_order_new')}<input value={x.order} maxLength={6} inputMode="numeric" autoComplete="off" onChange={(e) => set({ order: e.target.value })} /></label>
        {row?.used ? <p><small>{t('nb_used_hint')}</small></p> : null}
        {say ? <p role="alert">{say}</p> : null}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
