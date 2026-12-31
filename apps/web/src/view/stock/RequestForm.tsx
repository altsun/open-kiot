// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — VIEW hộp lập và sửa đề nghị điều chuyển. ADAPT open-pos@104b3075:react/src/features/khoChuyen/TransferRequestFormPage.tsx (TransferRequestFormDialog, FormBody).
import { useState } from 'react';
import { Btn, Confirm, Sheet } from '@bizcity/web-shell/ui-kit';
import { useRequestForm } from '../../controller/stock/useRequestForm';
import type { StockTransfers } from '../../controller/stock/useStockTransfers';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, sum } from '../../model/sale/money';
import { lineValue, maxOf, pickItem, type ReqLine } from '../../model/stock/request';
import type { RequestItem } from '../../model/stock/request-api';
import { signQty } from '../../model/stock/rows';
import { Finder } from './Finder';
import { CustomerBox, PlaceBox } from './PlaceBox';
import { RequestImport } from './RequestImport';
import { RequestLines } from './RequestLines';
import { sendNote, Waiting } from './parts';
import type { TabProps } from './StockPage';
import './stock.css';

export function RequestForm({ v, of, onDone, onClose, t, f }: { v: StockTransfers; of: string | null; onDone: (no: string) => void; onClose: () => void } & Pick<TabProps, 't' | 'f'>) {
  const k = useRequestForm(v, of, onDone, f), { head, lines, options: o } = k, { held, busy } = k.send;
  const [dup, setDup] = useState(true);
  const [asked, setAsked] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const why = (e: unknown) => { const x = cashierError(e, [], t, f); return [x.title, x.hint].filter(Boolean).join('. '); };
  const put = (next: ReqLine[], text: string | null) => { k.set({ lines: next }); setNote(text === null ? null : { text }); };
  const pick = (x: RequestItem) => { const r = pickItem(lines, x, dup, newId(), f); if ('error' in r) setNote({ text: t(`dn_${r.error}`, { sku: x.sku }), bad: true }); else put(r.lines, null); };
  const shut = () => { if (k.dirty) setLeaving(true); else onClose(); };
  const p = k.problem, issue = p ? t(p.key, 'skus' in p ? { skus: p.skus } : {}) : null, ready = o !== undefined || held !== null;
  const submit = () => { setAsked(true); if (held || !issue) k.submit(); };
  return (
    <Sheet open title={of ? t('dn_edit_title', { no: k.no }) : t('dn_new_title')} busy={busy} onClose={shut} error={sendNote(k.send, why, t) ?? (asked ? issue : null)}
      footer={<><span className="ks-sum"><span>{t('dn_value')}</span><b>{showMoney(sum(lines.map((l) => lineValue(l, f) ?? '0')), f)}</b></span><Btn onClick={shut} disabled={busy}>{t('cancel')}</Btn><Btn tone="primary" disabled={busy || !k.send.ready || !ready} onClick={submit}>{t(busy ? 'dn_saving' : held ? 'st_again' : of ? 'dn_save_edit' : 'dn_save')}</Btn></>}>
      {!ready ? <Waiting error={k.load.error} title={of ? 'dn_edit_failed' : 'dn_options_failed'} retry={k.load.again} t={t} f={f} /> : (
        // không dùng thẻ form: Enter ở các ô (quét mã, chọn chi nhánh) không được lưu phiếu
        <div className="ks-form ks-text st-form">
          <fieldset className="st-plain" disabled={held !== null}>
            <div className="st-two">
              <label>{t('dn_from')}<input readOnly value={o ? `${o.chi_nhanh} - ${o.kho}` : ''} /></label>
              <label>{t('dn_staff')}<input readOnly value={o?.staff_name ?? ''} /></label>
              <PlaceBox head={head} places={o?.receive ?? []} onChange={(x) => k.set({ head: x })} t={t} />
              <CustomerBox key={held?.key ?? 'moi'} head={head} call={v.call} onChange={(x) => k.set({ head: x })} t={t} f={f} />
              <label>{t('dn_reason')}<select value={head.reason} onChange={(e) => k.set({ head: { ...head, reason: e.target.value } })}>{(o?.reasons ?? [{ code: head.reason, label: '' }]).map((r) => <option key={r.code} value={r.code}>{[r.code, r.label].filter(Boolean).join(' — ')}</option>)}</select></label>
              <label>{t('dn_doc_note')}<textarea rows={1} maxLength={1000} placeholder={t('dn_doc_note_ph')} value={head.note} onChange={(e) => k.set({ head: { ...head, note: e.target.value } })} /></label>
            </div>
            {held ? null : (
              <div className="ks-filters">
                <Finder find={(q) => k.api.items(v.branch, q)} scope={`dn:${v.branch}`} onPick={pick} exact={(x, q) => [x.sku, ...x.barcodes].some((c) => c.toUpperCase() === q.toUpperCase())}
                  line={(x) => <>{t('dn_found_line', { sku: x.sku, unit: x.unit, price: showMoney(x.price, f) })} <b data-neg={signQty(x.qty) <= 0 ? '' : undefined}>{showQty(x.qty, f)}</b></>} t={t} f={f} />
                <label className="st-check"><input type="checkbox" checked={dup} onChange={(e) => setDup(e.target.checked)} /> {t('dn_allow_dup')}</label>
                <span className="ks-gap" /><Btn onClick={() => setImporting(true)}>{t('dn_import')}</Btn>
              </div>
            )}
            {note ? <p className={note.bad ? 'ks-warn' : 'st-note'} role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null}
            {k.lotsError ? <p className="ks-warn" role="alert">{t('dn_lots_failed')} {why(k.lotsError)}</p> : null}
            <RequestLines lines={lines} lots={k.lots} onChange={(next, c) => put(next, c && t('dn_capped', { sku: c.sku, max: showQty(maxOf(next, c, f), f), unit: c.unit }))} t={t} f={f} />
          </fieldset>
        </div>
      )}
      {importing ? <RequestImport lines={lines} keepDup={dup} onKeepDup={setDup} byCodes={(c) => k.api.byCodes(v.branch, c)} onAdd={(x) => { put([...lines, ...x], t('dn_i_added', { n: x.length })); setImporting(false); }} onClose={() => setImporting(false)} t={t} f={f} /> : null}
      {leaving ? <Confirm open title={t('dn_leave')} consequence={t('dn_leave_text')} confirmLabel={t('dn_leave_yes')} onCancel={() => setLeaving(false)} onConfirm={onClose} /> : null}
    </Sheet>
  );
}
