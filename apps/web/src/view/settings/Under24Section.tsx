// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — VIEW mục Hàng dưới 24 tháng: dán mã để thêm, tìm, bỏ.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { ADD_MAX, PER_PAGE, readSkus, under24Api, type Under24Page } from '../../model/settings/under24';
import type { SectionProps } from './SettingsPage';

export function Under24Section({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => under24Api(call), [call]), [text, setText] = useState(''), [find, setFind] = useState({ q: '', page: 1 }), [turn, setTurn] = useState(0), [paste, setPaste] = useState('');
  const [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const { got } = useLoaded<Under24Page>(JSON.stringify([find, turn]), () => api.list(find.q, find.page));
  const add = readSkus(paste);
  const write = async (put: string[], drop: string[], done: (n: number) => string) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { const r = await api.set(put, drop); if (put.length) setPaste(''); setNote({ ok: true, text: done(r.added) }); setTurn((n) => n + 1); } catch (e) {
      const x = cashierError(e, [], t, f);
      setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') });
    } finally { setBusy(false); }
  };
  const table = () => {
    if (!got) return <State kind="loading" />;
    if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
    const d = got.data, pages = Math.max(1, Math.ceil(d.total / PER_PAGE));
    return (
      <>
        <div className="ks-lines"><table aria-label={t('u24_title')}><thead><tr><th>{t('u24_sku')}</th><th>{t('u24_name')}</th><th /></tr></thead>
          <tbody>{d.items.length ? d.items.map((x) => (
            <tr key={x.sku}><td><b>{x.sku}</b></td><td>{x.name || '—'}</td><td>{canEdit ? <Btn size="sm" disabled={busy} aria-label={t('u24_drop', { sku: x.sku })} onClick={() => void write([], [x.sku], () => t('u24_removed', { sku: x.sku }))}>{t('u24_remove')}</Btn> : null}</td></tr>
          )) : <tr><td colSpan={3}>{t('u24_none')}</td></tr>}</tbody></table></div>
        {pages > 1 ? <nav aria-label={t('nq_pages')}><Btn size="sm" disabled={d.page <= 1} onClick={() => setFind({ ...find, page: d.page - 1 })}>{t('nq_prev')}</Btn><Btn size="sm" disabled={d.page >= pages} onClick={() => setFind({ ...find, page: d.page + 1 })}>{t('nq_next')}</Btn> <span>{t('u24_page', { page: d.page, pages, total: d.total })}</span></nav> : null}
      </>
    );
  };
  return (
    <section aria-label={t('u24_title')}>
      <p>{t('u24_intro')}</p>
      {canEdit ? (
        <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void write(add, [], (n) => t('u24_added', { n })); }}>
          <label>{t('u24_add')}<textarea rows={3} value={paste} onChange={(e) => { setPaste(e.target.value); setNote(null); }} /></label>
          <p><small>{add.length > ADD_MAX ? t('u24_many', { n: ADD_MAX }) : t('u24_add_hint')}</small></p>
          <Btn type="submit" tone="primary" disabled={busy || add.length === 0 || add.length > ADD_MAX}>{t('u24_do')}</Btn>
        </form>
      ) : <p><small>{t('st_read_only')}</small></p>}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setFind({ q: text, page: 1 }); }}>
        <input type="search" aria-label={t('u24_find')} placeholder={t('u24_find')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('nq_go')}</Btn>
      </form>
      {table()}
    </section>
  );
}
