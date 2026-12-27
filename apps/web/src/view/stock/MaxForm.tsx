// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW soạn phiếu đăng ký tồn max: tiêu đề, ghi chú, gợi ý của shop, tìm mã, nhập Excel, lưu nháp, gửi duyệt. ADAPT open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx (ExistingEditor, NewEditor, HeadFields, SaveButtons).
import { useEffect, useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useMaxForm } from '../../controller/stock/useMax';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { emptyNew, hintOf, mergeRows, sends, typeRow } from '../../model/stock/max';
import type { MaxKind } from '../../model/stock/max-api';
import { MaxFind } from './MaxFind';
import { MaxImport } from './MaxImport';
import { HaveRows, NewRows } from './MaxRows';
import { sendNote, Waiting } from './parts';
import type { TabProps } from './StockPage';

export function MaxForm({ v, kind, of, onDirty, onDone, onClose, t, f }: TabProps & { kind: MaxKind; of: string | null; onDirty: (x: boolean) => void; onDone: (ref: string, sent: boolean) => void; onClose: () => void }) {
  const k = useMaxForm(v, kind, of, onDone, f), { now, problem: p } = k, { held, busy, ready } = k.send;
  const [importing, setImporting] = useState(false), [said, setSaid] = useState('');
  useEffect(() => onDirty(k.dirty), [k.dirty]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ báo khi đổi
  if (!now) return <Waiting error={k.load.error} title="mx_open_failed" retry={k.load.again} t={t} f={f} />;
  const why = (e: unknown) => { const x = cashierError(e, [], t, f); return [x.title, x.hint].filter(Boolean).join('. '); }, more = (n: number) => (n > 0 ? ` ${t('mx_p_more', { n })}` : '');
  const issue = !p ? null : p.key === 'mx_p_bad' ? t(p.key, { sku: p.sku }) + more(p.more) : p.key === 'mx_p_new' ? t(p.key, { n: p.n, what: p.errors.map((e) => t(e)).join(', ') }) + more(p.more) : t(p.key);
  const note = sendNote(k.send, why, t) ?? issue, have = kind === 'existing', will = now.have.filter((r) => sends(hintOf(r, f))).length, ask = async () => { setSaid(''); if (await k.suggest() === 0) setSaid(t('mx_suggest_none')); };
  return (
    <section className="st-pane ks-form ks-text" aria-label={t('mx_form')}>
      <div className="ks-filters">
        <h2>{k.doc ? t('mx_edit_of', { no: k.doc.doc_no }) : t(have ? 'mx_new_have' : 'mx_new_new')}</h2>
        <span className="ks-gap" />
        {held ? null : <><Btn onClick={() => setImporting(true)}>{t('mx_import')}</Btn>{have ? <Btn disabled={k.asking} onClick={() => void ask()}>{t(k.asking ? 'mx_suggesting' : 'mx_suggest_get')}</Btn> : <Btn onClick={() => k.edit((d) => ({ ...d, fresh: [...d.fresh, emptyNew(newId())] }))}>{t('mx_add_line')}</Btn>}<Btn disabled={busy || !ready} onClick={() => k.save(false)}>{t('mx_save')}</Btn></>}
        <Btn tone="primary" disabled={busy || !ready} onClick={() => k.save(true)}>{t(busy ? 'mx_sending' : held ? 'st_again' : 'mx_send')}</Btn>
        <Btn disabled={busy} onClick={onClose}>{t('mx_close')}</Btn>
      </div>
      <p className="st-note">{t(have ? 'mx_help_have' : 'mx_help_new')}</p>
      {note ? <p className="ks-warn" role="alert">{note}</p> : null}
      {said ? <p className="st-note" role="status">{said}</p> : null}
      {k.failed ? <p className="ks-warn" role="alert">{t('mx_suggest_failed')} {why(k.failed)}</p> : null}
      <fieldset className="st-plain" disabled={held !== null}>
        <div className="st-two">
          <label>{t('mx_title')}<input autoComplete="off" maxLength={200} placeholder={t('mx_title_ph')} value={now.title} onChange={(e) => k.edit((d) => ({ ...d, title: e.target.value }))} /></label>
          <label>{t('mx_doc_note')}<input autoComplete="off" maxLength={1000} placeholder={t('mx_doc_note_ph')} value={now.note} onChange={(e) => k.edit((d) => ({ ...d, note: e.target.value }))} /></label>
        </div>
        {have ? (
          <>
            {held ? null : <MaxFind rows={now.have} find={(q) => k.api.find(v.branch, q)} scope={`mx:${v.branch}`} onType={(r) => k.edit((d) => ({ ...d, have: typeRow(d.have, r) }))} t={t} f={f} />}
            <p data-testid="mx-count">{t('mx_count', { n: now.have.length })}{will ? ` · ${t('mx_will', { n: will })}` : ''}</p>
            <HaveRows rows={now.have} onChange={(r) => k.edit((d) => ({ ...d, have: r(d.have) }))} t={t} f={f} />
          </>
        ) : <NewRows rows={now.fresh} onChange={(r) => k.edit((d) => ({ ...d, fresh: r(d.fresh) }))} t={t} f={f} />}
      </fieldset>
      {importing ? <MaxImport kind={kind} byCodes={(c) => k.api.byCodes(v.branch, c)} onClose={() => setImporting(false)} onAdd={(have, fresh) => {
        k.edit((d) => ({ ...d, have: mergeRows(d.have, have), fresh: [...d.fresh.filter((r) => r.name.trim() || r.text.trim()), ...fresh] }));
        setSaid(t('mx_i_added', { n: have.length + fresh.length })); setImporting(false);
      }} t={t} f={f} /> : null}
    </section>
  );
}
