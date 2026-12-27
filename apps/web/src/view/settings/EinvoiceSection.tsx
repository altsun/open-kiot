// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:26 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CT — VIEW mục Nơi phát hành hoá đơn (chuyển từ màn Gửi thuế, vì màn đó ẩn khi Kế toán phát hành). Đổi phải ghi lý do.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { shopInfo } from '../../controller/print/shop-info';
import { useLoaded } from '../../controller/useLoaded';
import { einvoiceApi, type Issuer } from '../../model/einvoice/api';
import { cashierError } from '../../model/sale/errors';
import type { SectionProps } from './SettingsPage';

const ISSUERS: readonly Issuer[] = ['none', 'kiot', 'accounting'];
export function EinvoiceSection({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => einvoiceApi(call), [call]), [turn, setTurn] = useState(0), { got } = useLoaded<Issuer>(`hoa-don:${turn}`, api.issuer);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  // Đầu trang ẩn hay hiện mục Gửi thuế ngay, không đợi mở lại máy bán
  const save = async (i: Issuer, reason: string) => { const { issuer } = await api.setIssuer(i, reason), now = shopInfo.now(); if (now) shopInfo.set({ ...now, einvoice_issuer: issuer }); return issuer; };
  return (
    <section aria-label={t('ei_issuer_label')}>
      <p>{t('ei_issuer_intro')}</p>
      <Editor first={got.data} save={save} canEdit={canEdit} t={t} f={f} />
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
    </section>
  );
}

function Editor({ first, save, canEdit, t, f }: { first: Issuer; save: (i: Issuer, reason: string) => Promise<Issuer> } & Pick<SectionProps, 'canEdit' | 't' | 'f'>) {
  const [now, setNow] = useState(first), [next, setNext] = useState(first), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async () => {
    setBusy(true); setNote(null);
    try { const got = await save(next, reason.trim()); setNow(got); setNext(got); setReason(''); setNote({ ok: true, text: t('ei_issuer_saved') }); } catch (e) { const x = cashierError(e, [], t, f); setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') }); } finally { setBusy(false); }
  };
  return (
    <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label>{t('ei_issuer_label')}<select value={next} disabled={!canEdit || busy} onChange={(e) => { setNext(e.target.value as Issuer); setNote(null); }}>{ISSUERS.map((i) => <option key={i} value={i}>{t(`ei_issuer.${i}`)}</option>)}</select></label>
      {next === 'accounting' ? <p><small>{t('ei_accounting_hint')}</small></p> : null}
      {canEdit && next !== now ? <label>{t('ei_issuer_reason')}<input value={reason} maxLength={500} autoComplete="off" onChange={(e) => setReason(e.target.value)} /></label> : null}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {canEdit ? <Btn type="submit" tone="primary" disabled={busy || next === now || reason.trim().length < 3}>{t('ei_issuer_save')}</Btn> : null}
    </form>
  );
}
