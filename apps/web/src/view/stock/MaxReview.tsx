// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:52 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DMD — VIEW phần duyệt của phiếu tồn max: chốt số từng chi nhánh, ghi chú duyệt, duyệt hoặc huỷ, gắn mã cho hàng mới. Chỉ người quản lý toàn cửa hàng thấy.
import { useState } from 'react';
import { Btn, Confirm, Sheet } from '@bizcity/web-shell/ui-kit';
import { useMaxApi } from '../../controller/stock/useMax';
import { useMaxReview, type ReviewAct } from '../../controller/stock/useMaxReview';
import { cashierError } from '../../model/sale/errors';
import type { MaxDoc, MaxLine } from '../../model/stock/max-api';
import { waitCount } from '../../model/stock/max-review';
import { Finder } from './Finder';
import { Qty, sendNote } from './parts';
import type { TabProps } from './StockPage';

export function MaxReview({ v, d, onDone, t, f }: TabProps & { d: MaxDoc; onDone: (act: ReviewAct) => void }) {
  const k = useMaxReview(v, d, onDone, f), api = useMaxApi(v), [ask, setAsk] = useState<'approve' | 'drop' | null>(null), [link, setLink] = useState<MaxLine | null>(null), { held, busy, ready } = k.send;
  const lock = busy || !ready || held !== null, open = d.status === 'submitted', fresh = d.kind === 'new_item', wait = waitCount(d);
  const note = sendNote(k.send, (e) => { const x = cashierError(e, [], t, f); return [x.title, x.hint].filter(Boolean).join('. '); }, t);
  return (
    <section aria-label={t('mx_r_title')}>
      <h3>{t(open ? 'mx_r_title' : 'mx_r_link_left')}</h3>
      {note ? <p className="ks-warn" role="alert">{note}</p> : k.bad ? <p className="ks-warn" role="alert">{t('mx_r_bad', { sku: k.bad.bad })}{k.bad.more ? ` ${t('mx_p_more', { n: k.bad.more })}` : ''}</p> : null}
      <div className="st-table"><table aria-label={t('mx_r_lines')}>
        <thead><tr><th>{t('st_sku')}</th><th>{t('st_name')}</th><th>{t('st_unit_short')}</th><th>{t('fund_branch')}</th><th className="ks-num">{t('mx_now')}</th><th className="ks-num">{t('mx_suggest')}</th><th className="ks-num">{t('mx_want')}</th><th className="ks-num">{t('mx_r_final')}</th><th>{t('st_note')}</th></tr></thead>
        <tbody>{k.rows.map((r) => (
          <tr key={r.key}>
            <td>{r.first ? <>{r.line.sku ? <b>{r.line.sku}</b> : t('mx_wait_link')}{fresh && !r.line.cells.some((c) => c.applied) ? <> <Btn size="sm" disabled={lock} aria-label={t('mx_r_link_of', { name: r.line.name })} onClick={() => setLink(r.line)}>{t(r.line.item_id ? 'mx_r_relink' : 'mx_r_link')}</Btn></> : null}</> : null}</td>
            <td>{r.first ? <>{r.line.name}{r.line.ncc_sku ? <small> · {r.line.ncc_sku}</small> : null}</> : null}</td><td>{r.first ? r.line.unit : null}</td><td>{r.chi_nhanh}</td>
            <Qty v={r.line.current_max} f={f} /><Qty v={r.line.suggested_max} f={f} /><Qty v={r.proposed} f={f} />
            {open ? <td><input className="ks-num st-sl" inputMode="decimal" autoComplete="off" disabled={lock} aria-label={t('mx_r_final_of', { sku: r.line.sku || r.line.name, branch: r.chi_nhanh })} value={r.text} onChange={(e) => k.type(r.key, e.target.value)} /></td> : <Qty v={r.final ?? r.proposed} f={f} />}
            <td>{r.first ? r.line.note : null}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="ks-filters">
        {open ? <label className="bz-field">{t('mx_r_note')}<input maxLength={1000} autoComplete="off" disabled={lock} value={k.note} onChange={(e) => k.setNote(e.target.value)} /></label> : null}
        <span className="ks-gap" />
        {held ? <Btn tone="primary" disabled={busy} onClick={k.again}>{t('st_again')}</Btn> : !open ? null : <><Btn tone="danger" disabled={lock} onClick={() => setAsk('drop')}>{t('mx_cancel_yes')}</Btn><Btn tone="primary" disabled={lock} onClick={() => { if (k.ready()) setAsk('approve'); }}>{t('mx_r_ok')}</Btn></>}
      </div>
      {ask === 'approve' ? <Confirm open title={t('mx_r_ask', { no: d.doc_no })} consequence={`${t('mx_r_ask_text')}${wait ? ` ${t('mx_r_ask_wait', { n: wait })}` : ''}`} confirmLabel={t('mx_r_ok')} onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); k.approve(); }} /> : null}
      {ask === 'drop' ? <Confirm open title={t('mx_r_drop_ask', { no: d.doc_no })} consequence={t('mx_cancel_text')} confirmLabel={t('mx_cancel_yes')} onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); k.drop(); }} /> : null}
      {link ? (
        <Sheet open title={t('mx_r_link_of', { name: link.name })} onClose={() => setLink(null)} footer={<Btn onClick={() => setLink(null)}>{t('mx_close')}</Btn>}>
          <p>{t(open ? 'mx_r_link_help' : 'mx_r_link_now')}</p>
          <Finder find={async (q) => (await api.find(v.branch, q)).map((x) => ({ ...x, qty: '0' }))} scope={`mx-gan:${v.branch}`} line={(x) => `${x.sku} · ${x.unit}`} onPick={(x) => { setLink(null); k.link(link.line_key, x.item_id); }} t={t} f={f} />
        </Sheet>
      ) : null}
    </section>
  );
}
