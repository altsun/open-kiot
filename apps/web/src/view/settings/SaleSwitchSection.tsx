// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:45 PM Johnny Chu - Chu Hoàng Anh] P5-QUATHUE — VIEW mục Quà có gửi thuế (chỉ nhắc, hay chặn không cho ra đơn) và mục Tiền ship thu hộ (tắt, hay bật): cùng một công tắc. Đổi phải ghi lý do.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { saleSwitchApi, type SaleSwitch } from '../../model/settings/sale-switch';
import type { SectionProps } from './SettingsPage';

export const GiftTaxSection = (p: SectionProps) => <SwitchSection {...p} field="gift_tax_block" word={{ title: 'gt_title', intro: 'gt_intro', off: 'gt_warn', on: 'gt_block', saved: 'gt_saved' }} />;
export const ShipSection = (p: SectionProps) => <SwitchSection {...p} field="ship_collect" word={{ title: 'sh_title', intro: 'sh_intro', off: 'sh_off', on: 'sh_on', saved: 'gt_saved' }} />;
interface Words { title: string; intro: string; off: string; on: string; saved: string }

function SwitchSection({ call, canEdit, t, f, field, word }: SectionProps & { field: SaleSwitch; word: Words }) {
  const api = useMemo(() => saleSwitchApi(call, field), [call, field]), [turn, setTurn] = useState(0), { got } = useLoaded<boolean>(`${field}:${turn}`, api.get);
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t(word.title)}>
      <p>{t(word.intro)}</p>
      <Editor first={got.data} save={api.save} canEdit={canEdit} name={field} word={word} t={t} f={f} />
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
    </section>
  );
}

function Editor({ first, save, canEdit, name, word, t, f }: { name: string; word: Words; first: boolean; save: (on: boolean, reason: string) => Promise<boolean> } & Pick<SectionProps, 'canEdit' | 't' | 'f'>) {
  const [now, setNow] = useState(first), [next, setNext] = useState(first), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async () => {
    setBusy(true); setNote(null);
    try { const got = await save(next, reason.trim()); setNow(got); setNext(got); setReason(''); setNote({ ok: true, text: t(word.saved) }); } catch (e) { const x = cashierError(e, [], t, f); setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') }); } finally { setBusy(false); }
  };
  return (
    <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {[false, true].map((on) => <label key={String(on)}><input type="radio" name={name} checked={next === on} disabled={!canEdit || busy} onChange={() => { setNext(on); setNote(null); }} /> {t(on ? word.on : word.off)}</label>)}
      {canEdit && next !== now ? <label>{t('ei_issuer_reason')}<input value={reason} maxLength={500} autoComplete="off" onChange={(e) => setReason(e.target.value)} /></label> : null}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {canEdit ? <Btn type="submit" tone="primary" disabled={busy || next === now || reason.trim().length < 3}>{t('dc_save')}</Btn> : null}
    </form>
  );
}
