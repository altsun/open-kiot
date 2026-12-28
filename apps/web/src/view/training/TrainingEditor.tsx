// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:56 AM Johnny Chu - Chu Hoàng Anh] L4-SOAN-DAO-TAO — VIEW soạn bài đào tạo: danh sách mọi bài bên trái, form bên phải. Open POS không có màn này (bài ghi thẳng vào bảng chung), nên bố cục theo màn xem.
import { useEffect, useState } from 'react';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { useSend } from '../../controller/useSend';
import type { KeyedCall } from '../../model/http';
import type { Words } from '../../model/report/grid';
import { TRAINING_HASH, trainingHash } from '../../model/training';
import { draftIssue, move, newDraft, newLesson, newTab, tidy, trainingEditApi, type Draft, type DraftBody, type DraftTab, type SavedDraft } from '../../model/training-edit';
import { errorCode } from '../../model/sale/attempt';
import { sendNote } from '../send-note';
import { Waiting } from '../stock/parts';
import { LessonFields } from './LessonFields';

const NEW = '';
export function TrainingEditor({ call, scope, w }: { call: KeyedCall; scope: string; w: Words }) {
  const { t } = w, r = useFresh('dao-tao-soan', () => trainingEditApi(call).list());
  const [code, setCode] = useState<string | null>(null), [dirty, setDirty] = useState(false), [leave, setLeave] = useState<(() => void) | null>(null), [saved, setSaved] = useState('');
  if (!r.data) return <Waiting error={r.error} title="dao_failed" retry={r.again} t={t} f={w.f} />;
  const items = r.data.items, open = code ?? items[0]?.code ?? NEW, now = items.find((x) => x.code === open);
  const guard = (go: () => void) => { if (dirty) setLeave(() => go); else go(); };
  const pick = (c: string) => guard(() => { setSaved(''); setDirty(false); setCode(c); });
  return (
    <>
      <nav aria-label={t('sd_list')}>
        <Btn onClick={() => guard(() => { location.hash = now?.active ? trainingHash(now.code) : TRAINING_HASH; })}>{t('sd_back')}</Btn>
        {items.map((x) => <button key={x.code} type="button" aria-current={x.code === open || undefined} onClick={() => pick(x.code)}>{x.title}{x.active ? '' : ` (${t('sd_hidden')})`}</button>)}
        <Btn aria-current={open === NEW || undefined} onClick={() => pick(NEW)}>{t('sd_new')}</Btn>
      </nav>
      <DraftForm key={`${open}:${now?.version ?? ''}`} was={now ?? null} order={(items.at(-1)?.sort_order ?? 0) + 10} api={trainingEditApi(call)} scope={scope} w={w} note={saved} onDirty={(d) => { setDirty(d); if (d) setSaved(''); }}
        onReload={() => { void r.run().then(() => { setDirty(false); setSaved(''); }, () => undefined); }}
        onSaved={(c, title) => { void r.run().then(() => { setDirty(false); setCode(c); setSaved(t('sd_saved', { title })); }, () => undefined); }} />
      {leave ? <Confirm open title={t('sd_leave')} consequence={t('sd_leave_text')} confirmLabel={t('sd_leave_yes')} onCancel={() => setLeave(null)} onConfirm={() => { const go = leave; setLeave(null); setDirty(false); go(); }} /> : null}
    </>
  );
}

interface FormProps { was: SavedDraft | null; order: number; api: ReturnType<typeof trainingEditApi>; scope: string; w: Words; note: string; onDirty: (d: boolean) => void; onReload: () => void; onSaved: (code: string, title: string) => void }
function DraftForm({ was, order, api, scope, w: { t, f }, note, onDirty, onReload, onSaved }: FormProps) {
  const [d, setD] = useState<Draft>(() => was ?? newDraft(order)), [asked, setAsked] = useState(false);
  const x = useSend<DraftBody, { code: string }>(`${scope}:dao-tao:${was?.code ?? '+'}`, (b, key) => api.save(b, key), (_, b) => onSaved(b.code, b.title)), { held } = x;
  useEffect(() => { if (held) { const { based_on: _, ...body } = held.body; setD(body); onDirty(true); } }, [held]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi có ý định dở
  const set = (v: Partial<Draft>) => { setD({ ...d, ...v }); onDirty(true); };
  const tab = (i: number, v: Partial<DraftTab>) => set({ tabs: d.tabs.map((y, n) => (n === i ? { ...y, ...v } : y)) });
  const clean = tidy(d), bad = draftIssue(clean), err = sendNote(x, t, f) ?? (asked && bad ? t(bad.key, { tab: bad.tab ?? '', lesson: bad.lesson ?? '' }) : null);
  const submit = () => {
    if (held) { void x.submit(held.body); return; }
    setAsked(true);
    if (!bad) void x.submit({ code: clean.code, title: clean.title, type: clean.type, sort_order: clean.sort_order, active: clean.active, tabs: clean.tabs, based_on: was?.version ?? '' });
  };
  return (
    <form className="ks-form ks-text dt-edit" aria-label={was ? t('sd_edit', { title: was.title }) : t('sd_new')} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <fieldset className="ks-held" disabled={held !== null || x.busy}>
        <label>{t('sd_code')}<input value={d.code} maxLength={40} readOnly={was !== null} autoComplete="off" onChange={(e) => set({ code: e.target.value })} /></label>
        <label>{t('sd_title')}<input value={d.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} /></label>
        <label>{t('sd_type')}<input value={d.type} maxLength={100} onChange={(e) => set({ type: e.target.value })} /></label>
        <label>{t('sd_order')}<input type="number" min={0} max={100000} value={Number.isNaN(d.sort_order) ? '' : d.sort_order} onChange={(e) => set({ sort_order: e.target.valueAsNumber })} /></label>
        <label className="ks-check"><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} /> {t('sd_active')}</label>
        {d.tabs.map((y, i) => (
          <section key={i} className="ks-card" aria-label={t('sd_tab', { n: i + 1 })}>
            <h3>{t('sd_tab', { n: i + 1 })}</h3>
            <label>{t('sd_tab_title')}<input value={y.title} maxLength={200} onChange={(e) => tab(i, { title: e.target.value })} /></label>
            {y.lessons.map((l, n) => (
              <fieldset key={n} className="dt-lesson"><legend>{t('sd_lesson', { tab: i + 1, n: n + 1 })}</legend>
                <LessonFields l={l} set={(v) => tab(i, { lessons: y.lessons.map((z, m) => (m === n ? { ...z, ...v } : z)) })} t={t} />
                <p><Btn disabled={n === 0} onClick={() => tab(i, { lessons: move(y.lessons, n, -1) })}>{t('sd_up')}</Btn> <Btn onClick={() => tab(i, { lessons: y.lessons.filter((_, m) => m !== n) })}>{t('sd_drop_lesson')}</Btn></p>
              </fieldset>
            ))}
            <p><Btn disabled={y.lessons.length >= 100} onClick={() => tab(i, { lessons: [...y.lessons, newLesson()] })}>{t('sd_add_lesson')}</Btn> <Btn disabled={i === 0} onClick={() => set({ tabs: move(d.tabs, i, -1) })}>{t('sd_tab_up')}</Btn> <Btn disabled={d.tabs.length === 1} onClick={() => set({ tabs: d.tabs.filter((_, m) => m !== i) })}>{t('sd_drop_tab')}</Btn></p>
          </section>
        ))}
        <p><Btn disabled={d.tabs.length >= 50} onClick={() => set({ tabs: [...d.tabs, newTab()] })}>{t('sd_add_tab')}</Btn></p>
      </fieldset>
      {err ? <p role="alert">{err}</p> : note ? <p role="status">{note}</p> : null}
      {errorCode(x.error) === 'TRAINING_CHANGED' ? <p><Btn onClick={onReload}>{t('sd_reload')}</Btn></p> : null}
      <Btn type="submit" tone="primary" disabled={x.busy || !x.ready}>{t(held ? 'send_again' : 'sd_save')}</Btn>
    </form>
  );
}
