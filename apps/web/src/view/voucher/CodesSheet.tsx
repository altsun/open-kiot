// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — VIEW hộp mã của một đợt: phát theo số điện thoại, theo lô, nạp mã đã in; tra mã; thu hồi mã chưa dùng.
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import { CODES_PER_PAGE, issueBody, type Campaign, type Issued, type IssueMode, type VoucherAdminApi, type VoucherCode } from '../../model/voucher/admin';

interface Props { api: VoucherAdminApi; row: Campaign; onClose: () => void; t: ShellT; f: Fmt }

export function CodesSheet({ api, row, onClose, t, f }: Props) {
  const [turn, setTurn] = useState(0);
  return (
    <Sheet open title={t('va_codes_of', { code: row.code })} onClose={onClose} footer={<Btn onClick={onClose}>{t('va_close')}</Btn>}>
      {row.status === 'active' ? <Issue api={api} row={row} onDone={() => setTurn((n) => n + 1)} t={t} f={f} /> : <p>{t('va_stopped_hint')}</p>}
      <Codes key={turn} api={api} row={row} t={t} f={f} />
    </Sheet>
  );
}

function Issue({ api, row, onDone, t, f }: Omit<Props, 'onClose'> & { onDone: () => void }) {
  const [x, setX] = useState({ mode: 'generate' as IssueMode, phones: '', per: '1', prefix: '', qty: '', rows: '' }), [busy, setBusy] = useState(false), [say, setSay] = useState(''), [done, setDone] = useState<Issued | null>(null);
  /** Khoá của lần phát đang dở: gửi lại cùng nội dung thì dùng lại, để mất trả lời không phát hai lần. */
  const intent = useRef<{ of: string; key: string } | null>(null), set = (p: Partial<typeof x>) => { setX((v) => ({ ...v, ...p })); setSay(''); };
  const send = async () => {
    const r = issueBody(x);
    if ('bad' in r) return setSay(t(`va_bad.i_${r.bad}`));
    const of = JSON.stringify(r.body);
    if (intent.current?.of !== of) intent.current = { of, key: newId() };
    setBusy(true); setSay('');
    try { setDone(await api.issue(row.id, r.body, intent.current.key)); intent.current = null; set({ phones: '', qty: '', rows: '' }); onDone(); } catch (e) { const m = cashierError(e, [], t, f); setSay([m.title, m.hint].filter(Boolean).join('. ')); } finally { setBusy(false); }
  };
  const input = (k: 'per' | 'prefix' | 'qty', label: string) => <label>{label}<input value={x[k]} maxLength={12} autoComplete="off" onChange={(e) => set({ [k]: e.target.value })} /></label>;
  return (
    <form className="ks-form" aria-label={t('va_issue')} onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label>{t('va_mode')}<select value={x.mode} onChange={(e) => set({ mode: e.target.value as IssueMode })}>{(['generate', 'batch', 'import'] as const).map((m) => <option key={m} value={m}>{t(`va_mode.${m}`)}</option>)}</select></label>
      {x.mode === 'generate' ? <><label>{t('va_phones')}<textarea rows={3} value={x.phones} onChange={(e) => set({ phones: e.target.value })} /></label>{input('per', t('va_per_phone'))}</> : null}
      {x.mode === 'batch' ? input('qty', t('va_qty')) : null}
      {x.mode === 'import' ? <label>{t('va_rows')}<textarea rows={4} value={x.rows} onChange={(e) => set({ rows: e.target.value })} /></label> : input('prefix', t('va_prefix'))}
      {say ? <p role="alert">{say}</p> : null}
      <div><Btn type="submit" tone="primary" disabled={busy}>{t('va_issue')}</Btn></div>
      {done ? (
        <div role="status">
          <p>{t('va_issued', { n: done.created.length })}</p>
          {done.created.length ? <textarea readOnly rows={4} aria-label={t('va_issued_codes')} value={done.created.map((c) => (c.phone ? `${c.code}, ${c.phone}` : c.code)).join('\n')} onFocus={(e) => e.target.select()} /> : null}
          {done.skipped.length ? <ul aria-label={t('va_skipped')}>{done.skipped.slice(0, 50).map((s) => <li key={s.row}>{t('va_skip_row', { row: s.row, what: s.code || s.phone || '—' })}: {t(`va_skip.${s.reason}`)}</li>)}</ul> : null}
        </div>
      ) : null}
    </form>
  );
}

function Codes({ api, row, t, f }: Omit<Props, 'onClose'>) {
  const [text, setText] = useState(''), [find, setFind] = useState({ q: '', page: 1 }), [turn, setTurn] = useState(0), [drop, setDrop] = useState<{ code: string; reason: string; say: string } | null>(null), [busy, setBusy] = useState(false);
  const { got } = useLoaded<{ total: number; codes: VoucherCode[] }>(JSON.stringify([row.id, find, turn]), () => api.codes(row.id, find.q, find.page));
  const revoke = async () => {
    if (!drop || busy) return;
    setBusy(true);
    try { await api.revoke(drop.code, drop.reason.trim()); setDrop(null); setTurn((n) => n + 1); } catch (e) { setDrop({ ...drop, say: cashierError(e, [], t, f).title }); } finally { setBusy(false); }
  };
  const d = got && 'data' in got ? got.data : null, pages = d ? Math.max(1, Math.ceil(d.total / CODES_PER_PAGE)) : 1;
  return (
    <section aria-label={t('va_codes')}>
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setFind({ q: text.trim(), page: 1 }); }}>
        <input type="search" aria-label={t('va_code_find')} placeholder={t('va_code_find')} maxLength={64} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('va_find')}</Btn>
      </form>
      {!got ? <State kind="loading" /> : !d ? <p role="alert">{t('va_failed')} <Btn size="sm" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn></p> : (
        <div className="ks-lines"><table aria-label={t('va_codes')}><thead><tr><th>{t('va_code_one')}</th><th>{t('va_phone')}</th><th>{t('va_status')}</th><th>{t('va_to')}</th><th /></tr></thead>
          <tbody>{d.codes.length ? d.codes.map((c) => (
            <tr key={c.code}><td><b>{c.code}</b></td><td>{c.phone || '—'}</td><td>{t(`va_st.${c.status}`)}{c.used_sale_no ? ` · ${c.used_sale_no}${c.amount ? ` · ${showMoney(c.amount, f)}` : ''}` : ''}{c.revoke_reason ? ` · ${c.revoke_reason}` : ''}</td><td>{c.expires_on ? c.expires_on.split('-').reverse().join('/') : t('va_forever')}</td>
              <td>{c.status === 'active' ? <Btn size="sm" aria-label={t('va_revoke_of', { code: c.code })} onClick={() => setDrop({ code: c.code, reason: '', say: '' })}>{t('va_revoke')}</Btn> : null}</td></tr>
          )) : <tr><td colSpan={5}>{t('va_no_code')}</td></tr>}</tbody></table></div>
      )}
      {pages > 1 ? <nav aria-label={t('nq_pages')}><Btn size="sm" disabled={find.page <= 1} onClick={() => setFind({ ...find, page: find.page - 1 })}>{t('nq_prev')}</Btn><Btn size="sm" disabled={find.page >= pages} onClick={() => setFind({ ...find, page: find.page + 1 })}>{t('nq_next')}</Btn></nav> : null}
      {drop ? (
        <form className="ks-form" aria-label={t('va_revoke_of', { code: drop.code })} onSubmit={(e) => { e.preventDefault(); void revoke(); }}>
          <label>{t('va_revoke_why', { code: drop.code })}<input autoFocus value={drop.reason} maxLength={500} autoComplete="off" onChange={(e) => setDrop({ ...drop, reason: e.target.value, say: '' })} /></label>
          {drop.say ? <p role="alert">{drop.say}</p> : null}
          <div className="ks-chips"><Btn onClick={() => setDrop(null)}>{t('va_keep')}</Btn><Btn type="submit" tone="primary" disabled={busy || drop.reason.trim().length < 3}>{t('va_revoke')}</Btn></div>
        </form>
      ) : null}
    </section>
  );
}
