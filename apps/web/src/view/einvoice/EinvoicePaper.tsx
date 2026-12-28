// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:50 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — VIEW bản PDF và gửi email của hoá đơn đã có số. ADAPT open-pos@104b3075:react/src/features/einvoice/{EinvoicePdfDialog,TaxStatusDetailDialog}.tsx.
import { useEffect, useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { cleanEmails, type EinvoiceApi, type Mail } from '../../model/einvoice/api';
import { newId } from '../../model/http';
import { errorCode } from '../../model/sale/attempt';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';

const EMAILS_MAX = 10, PDF_ASKS = 8, PDF_EVERY_MS = 2_000;
/** Nhà cung cấp còn đang làm bản PDF thì hỏi lại, không bắt người bán bấm tiếp. */
async function pdfWhenReady<T>(ask: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) try { return await ask(); } catch (e) {
    if (errorCode(e) !== 'PDF_PENDING' || n >= PDF_ASKS) throw e;
    await new Promise((ok) => { setTimeout(ok, PDF_EVERY_MS); });
  }
}
interface Props { api: EinvoiceApi; saleId: string; /** Có thì là hoá đơn điều chỉnh của phiếu trả này. */ returnNo?: string; canMail: boolean; /** Mở ra là lấy PDF luôn. */ auto?: boolean; mail?: Mail | null; /** Địa chỉ của thư còn đang gửi. */ mailing?: string; firstEmail?: string; onMailed?: () => void; t: ShellT; f: Fmt }

export function EinvoicePaper({ api, saleId, returnNo, canMail, auto = false, mail, mailing = '', firstEmail = '', onMailed, t, f }: Props) {
  const [pdf, setPdf] = useState<{ url: string; name: string } | null>(null), [emails, setEmails] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<'pdf' | 'mail' | null>(null), [error, setError] = useState('');
  const key = useRef({ body: '', id: '' });
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);
  const run = async (what: 'pdf' | 'mail', work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what); setError('');
    try { await work(); } catch (e) { const x = cashierError(e, [], t, f); setError([x.title, x.hint].filter(Boolean).join('. ')); } finally { setBusy(null); }
  };
  const view = () => run('pdf', async () => {
    const r = await pdfWhenReady(() => api.pdf(saleId, returnNo));
    setPdf({ url: URL.createObjectURL(new Blob([Uint8Array.from(atob(r.content), (c) => c.charCodeAt(0))], { type: r.content_type })), name: r.filename });
  });
  useEffect(() => { if (auto) void view(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ lần mở đầu
  const send = () => {
    const c = cleanEmails(emails ?? []);
    if (c.problem) { setError(t(c.problem, { list: c.bad.join(', ') })); return; }
    const body = c.emails.join();
    if (key.current.body !== body) key.current = { body, id: newId() }; // mất trả lời rồi bấm lại đúng danh sách cũ thì không gửi thư lần hai
    void run('mail', async () => { await api.email(saleId, c.emails, key.current.id); key.current = { body: '', id: '' }; setEmails(null); onMailed?.(); });
  };
  return (
    <section aria-label={t('ei_paper')}>
      <div className="ks-chips">
        {pdf ? <a className="bz-btn" href={pdf.url} download={pdf.name}>{t('ei_pdf_save')}</a> : <Btn size="sm" disabled={busy !== null} onClick={() => void view()}>{t(busy === 'pdf' ? 'ei_pdf_loading' : 'ei_pdf_view')}</Btn>}
        {canMail ? <Btn size="sm" aria-pressed={emails !== null} onClick={() => { setError(''); setEmails(emails ? null : [firstEmail]); }}>{t('ei_mail')}</Btn> : null}
      </div>
      {mailing ? <small role="status">{t('ei_mail_waiting', { to: mailing })}</small>
        : mail ? <small className={mail.ok ? undefined : 'ks-warn'} role="status">{t(mail.ok ? 'ei_mail_ok' : mail.unsure ? 'ei_mail_unsure' : 'ei_mail_failed', { to: mail.message })}</small> : null}
      {emails ? (
        <form className="ks-ei-buyer" onSubmit={(ev) => { ev.preventDefault(); send(); }}>
          {emails.map((v, n) => (
            <div key={n}><label>{t('ei_mail_n', { n: n + 1 })}<input type="text" inputMode="email" maxLength={200} autoComplete="off" autoFocus={n === emails.length - 1} value={v} onChange={(ev) => setEmails(emails.map((x, i) => (i === n ? ev.target.value : x)))} /></label>
              {emails.length > 1 ? <Btn size="sm" aria-label={t('ei_mail_drop', { n: n + 1 })} onClick={() => setEmails(emails.filter((_, i) => i !== n))}>{t('ei_mail_remove')}</Btn> : null}</div>
          ))}
          <p>{emails.length < EMAILS_MAX ? <Btn size="sm" onClick={() => setEmails([...emails, ''])}>{t('ei_mail_add')}</Btn> : null} <Btn size="sm" type="submit" tone="primary" disabled={busy !== null}>{t(busy === 'mail' ? 'ei_mail_sending' : 'ei_mail_send')}</Btn></p>
        </form>
      ) : null}
      {error ? <p className="ks-warn" role="alert">{error}</p> : null}
      {pdf ? <iframe title={pdf.name} src={pdf.url} style={{ width: '100%', height: '60vh', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }} /> : null}
    </section>
  );
}
