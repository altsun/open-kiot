// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] P5-TT — VIEW mục Đơn tối thiểu: một ô số tiền.
import { useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useMinTotal } from '../../controller/settings/useMinTotal';
import { cashierError } from '../../model/sale/errors';
import { showMoney } from '../../model/sale/money';
import { readMin } from '../../model/settings/min-total';
import { BranchMinTable } from './BranchMinTable';
import type { SectionProps } from './SettingsPage';

export function MinTotalSection({ call, canEdit, t, f }: SectionProps) {
  const v = useMinTotal(call);
  if (!v.got) return <State kind="loading" />;
  if ('error' in v.got) { const e = cashierError(v.got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={v.reload}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t('mt_title')}>
      <p>{t('mt_intro')}</p>
      <Editor now={v.got.data} save={v.save} canEdit={canEdit} t={t} f={f} />
      <BranchMinTable call={call} canEdit={canEdit} t={t} f={f} />
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
    </section>
  );
}

function Editor({ now, save, canEdit, t, f }: { now: number; save: (n: number) => Promise<number> } & Pick<SectionProps, 'canEdit' | 't' | 'f'>) {
  const [text, setText] = useState(() => showMoney(String(now), f)), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const min = readMin(text);
  const submit = async () => {
    if (min === null || busy) return;
    setBusy(true); setNote(null);
    try { setText(showMoney(String(await save(min)), f)); setNote({ ok: true, text: t('mt_saved') }); } catch (e) { const x = cashierError(e, [], t, f); setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') }); } finally { setBusy(false); }
  };
  return (
    <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label>{t('mt_label')}<input value={text} inputMode="numeric" autoComplete="off" readOnly={!canEdit} aria-invalid={min === null || undefined} onChange={(e) => { setText(e.target.value); setNote(null); }} /></label>
      <p><small>{t('mt_hint')}</small></p>
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {canEdit ? <Btn type="submit" tone="primary" disabled={busy || min === null}>{t('dc_save')}</Btn> : null}
    </form>
  );
}
