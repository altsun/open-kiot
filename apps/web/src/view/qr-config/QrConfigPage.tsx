// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — VIEW màn Cấu hình QR và bill của cửa hàng: hai ảnh, người điền, thông tin trên phiếu, tài khoản, ghi chú, cam kết. ADAPT open-pos react/src/features/qrConfig/QrConfigPage.tsx; quản trị có thêm thẻ Tổng hợp.
import { useId, useState, type HTMLAttributes, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { usePreview, useQrForm, useQrImage, useQrSetup, useQrShop, type FormIssue } from '../../controller/qr-config/useQrConfig';
import { useSaleT } from '../../i18n/sale';
import { isOverviewHash, QR_OVERVIEW_HASH, QR_SETUP_HASH, type QrForm, type QrSetup, type QrSetupApi, type Which } from '../../model/qr-config/api';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { QrOverview } from './QrOverview';
import './qr-config.css';
import { PageHead } from '../shell/PageHead';

interface P { t: ShellT; f: Fmt }
export const Failed = ({ error, title, retry, t, f }: P & { error: unknown; title: string; retry: () => void }) => { const e = cashierError(error, [], t, f); return <State kind="error" error={{ message: title, hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={retry}>{t('retry')}</Btn>} />; };

export function QrConfigPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const x = useQrSetup(call, identity), { t, f } = useSaleT(), all = isOverviewHash(hash);
  return (
    <CounterFrame c={x} here="qr-config" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {(quay) => (
        <main className="ks-orders qc">
          <PageHead title={t('qc_title')} />
          {x.canReview ? <nav className="ks-chips" aria-label={t('qc_views')}>{([[QR_SETUP_HASH, 'qc_mine', !all], [QR_OVERVIEW_HASH, 'qc_all', all]] as const).map(([href, label, on]) => <a key={href} href={href} className="bz-chip" aria-current={on ? 'page' : undefined}>{t(label)}</a>)}</nav> : null}
          {all ? (x.canReview ? <QrOverview api={x.api} t={t} f={f} /> : <State kind="denied" title={t('qc_denied')} />) : <Shop key={quay} api={x.api} quay={quay} t={t} f={f} />}
        </main>
      )}
    </CounterFrame>
  );
}

function Shop({ api, quay, t, f }: P & { api: QrSetupApi; quay: string }) {
  const x = useQrShop(api, quay), [sent, setSent] = useState(0), { got } = x;
  if (!got) return <State kind="loading" title={t('qc_loading')} />;
  if ('error' in got) return <Failed error={got.error} title={t('qc_failed')} retry={x.refresh} t={t} f={f} />;
  return <>{sent ? <p className="ks-ok" role="status">{t('qc_sent')}</p> : null}<Form key={got.data.config?.submit_count ?? 0} api={api} quay={quay} state={got.data} turn={sent} onDone={() => { setSent((n) => n + 1); x.refresh(); }} t={t} f={f} /></>;
}

function issueText(i: FormIssue | null, t: ShellT, f: Fmt): string | null {
  if (!i) return null;
  if ('text' in i) return i.text;
  if ('missing' in i) return t('qc_missing', { what: i.missing.map((k) => t(`qc_need.${k}`)).join(', ') });
  if ('confirm' in i) return t('qc_tick');
  const e = cashierError(i.error, [], t, f);
  return [e.title, e.hint].filter(Boolean).join('. ');
}

const ROLES = ['lead', 'manager', 'seller', 'cashier', 'owner'] as const;
function Form({ api, quay, state, turn, onDone, t, f }: P & { api: QrSetupApi; quay: string; state: QrSetup; turn: number; onDone: () => void }) {
  const { config: c, missing, banks } = state, x = useQrForm(api, quay, c, onDone), roles = useId(), bad = issueText(x.issue, t, f);
  const field = (k: keyof QrForm, o: { required?: boolean; mode?: HTMLAttributes<HTMLInputElement>['inputMode']; list?: string; max?: number } = {}) => (
    <label className="bz-field">{t(`qc_f.${k}`)}{o.required ? ' *' : ''}<input autoComplete="off" value={x.v[k]} inputMode={o.mode} list={o.list} maxLength={o.max ?? 190} required={o.required} onChange={(e) => x.set(k, e.target.value)} /></label>);
  const image = (which: Which, saved: boolean) => <ImagePick which={which} saved={saved ? c!.id : null} api={api} turn={turn} picked={x.files[which]} onPick={(file) => void x.pick(which, t(`qc_label.${which}`), file)} t={t} />;
  return (
    <form className="qc-form" noValidate onSubmit={(e) => { e.preventDefault(); void x.submit(); }}>
      <div className="qc-state" data-status={c?.status ?? 'none'} data-testid="qc-state">
        {missing.length ? <><b>{t('qc_still')}</b><span className="ks-chips">{missing.map((k) => <Badge key={k} tone="warning">{t(`qc_need.${k}`)}</Badge>)}</span></>
          : <><b>{t(`qc_shop.${c!.status}`)}</b><span>{t('qc_by', { who: c!.submitter_name || c!.submitted_by_name, when: dateTime(c!.submitted_at, f) })}</span></>}
        {!missing.length && !(c!.status === 'approved' && c!.bank_bin && c!.account_number) ? <p>{t('qc_no_account')}</p> : null}
        {c?.admin_note ? <p>{t('qc_admin_note')}: {c.admin_note}</p> : null}
      </div>
      <div className="ks-two">{image('qr_image', !!c?.has_qr)}{image('bill_image', !!c?.has_bill)}</div>
      <Block title={t('qc_who')} hint={t('qc_who_hint')}>
        {field('submitter_name', { required: true })}{field('contact_phone', { required: true, mode: 'tel', max: 50 })}{field('submitter_role', { required: true, list: roles, max: 120 })}
        <datalist id={roles}>{ROLES.map((r) => <option key={r} value={t(`qc_role.${r}`)} />)}</datalist>
      </Block>
      <Block title={t('qc_bill')} hint={t('qc_bill_hint')}>
        {field('bill_shop_name')}{field('bill_phone', { mode: 'tel', max: 50 })}{field('bill_address')}
        <label className="bz-field">{t('qc_f.bank_bin')}<select value={x.v.bank_bin} onChange={(e) => x.set('bank_bin', e.target.value)}><option value="">{t('qc_bank_none')}</option>{banks.map((b) => <option key={b.bin} value={b.bin}>{b.name} ({b.code})</option>)}</select></label>
        {field('account_number', { mode: 'numeric', max: 50 })}{field('account_holder')}
      </Block>
      <Block title={t('qc_note')} hint={t('qc_optional')}><label className="bz-field qc-wide">{t('qc_f.shop_note')}<textarea rows={3} maxLength={2000} value={x.v.shop_note} placeholder={t('qc_note_ph')} onChange={(e) => x.set('shop_note', e.target.value)} /></label></Block>
      <label className="qc-tick"><input type="checkbox" checked={x.confirmed} onChange={(e) => x.setConfirmed(e.target.checked)} /><span>{t('qc_confirm')}</span></label>
      {bad ? <p className="bz-err" role="alert">{bad}</p> : null}
      <div><Btn type="submit" tone="primary" busy={x.busy}>{t(x.busy ? 'qc_sending' : missing.length ? 'qc_send' : 'qc_resend')}</Btn></div>
    </form>
  );
}
const Block = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => <section className="ks-card" aria-label={title}><h2>{title}</h2><small>{hint}</small><div className="qc-grid">{children}</div></section>;

function ImagePick({ which, saved, api, turn, picked, onPick, t }: { which: Which; saved: string | null; api: QrSetupApi; turn: number; picked: Parameters<typeof usePreview>[0]; onPick: (f: File | null) => void; t: ShellT }) {
  const got = useQrImage(api, saved, which, turn), preview = usePreview(picked), src = preview || (got && 'data' in got ? got.data : ''), title = t(`qc_label.${which}`);
  return (
    <section className="ks-card" aria-label={title}>
      <h2>{title} * <Badge tone={picked ? 'info' : saved ? 'success' : 'warning'}>{t(picked ? 'qc_new' : saved ? 'qc_have' : 'qc_none')}</Badge></h2>
      <div className="qc-image">{src ? <img src={src} alt={title} /> : <span>{t(got && 'error' in got ? 'qc_image_failed' : saved && !got ? 'qc_image_loading' : `qc_ph.${which}`)}</span>}</div>
      <label className="bz-field">{t(src ? 'qc_change' : 'qc_choose')}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { onPick(e.target.files?.[0] ?? null); }} /></label>
    </section>
  );
}
