// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — VIEW mục Chênh lệch tồn của quầy: bảng lệch, giải trình, cân hàng. ADAPT open-pos@104b3075:templates/front/pos-recon-gate.php.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { stockDiffApi, type DiffState, type StockDiffApi } from '../../model/settings/stock-diff';
import { AskSheet } from '../stock/AskSheet';
import { Qty, Waiting } from '../stock/parts';
import type { SectionProps } from './SettingsPage';
import { StockDiffAdmin } from './StockDiffAdmin';

export function StockDiffSection(p: SectionProps) {
  const { call, quay, canRead, t, f } = p, api = useMemo(() => stockDiffApi(call), [call]), r = useFresh(`lech-ton:${quay}`, () => api.state(quay));
  return (
    <section aria-label={t('ld_title')}>
      {r.data ? <Panel key={r.data.snapshot?.id ?? ''} s={r.data} api={api} again={r.again} busy={r.busy} {...p} /> : <Waiting error={r.error} title="ld_failed" retry={r.again} t={t} f={f} />}
      {canRead ? <StockDiffAdmin api={api} onDone={r.again} {...p} /> : null}
    </section>
  );
}

function Panel({ s, api, again, busy, quay, scope, t, f }: { s: DiffState; api: StockDiffApi; again: () => void; busy: boolean } & SectionProps) {
  const [ask, setAsk] = useState(false), n = s.lines.length, id = s.snapshot?.id ?? '', words = { kho: s.kho, n, ...s.hours };
  const text = s.reason === 'diff' ? t(s.blocked ? 'ld_blocked' : 'ld_later', words) : t(`ld_${s.reason}`, words);
  const note = (item_id: string, now: string, label: string) => <Note key={item_id} label={label} now={now} save={(x) => api.note({ quay, snapshot_id: id, item_id, note: x }, newId())} t={t} f={f} />;
  return (
    <>
      <p role={s.blocked ? 'alert' : 'status'}>{text}</p>
      {s.snapshot ? <p><small>{t('ld_snapshot', { source: s.snapshot.source, at: new Date(s.snapshot.taken_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) })}</small></p> : null}
      <Btn disabled={busy} onClick={again}>{t('ld_recheck')}</Btn>
      {n === 0 ? null : (
        <>
          <div className="ks-lines"><table><thead><tr><th>{t('ld_item')}</th><th className="ks-num">{t('ld_expected')}</th><th className="ks-num">{t('ld_on_hand')}</th><th className="ks-num">{t('ld_diff')}</th><th>{t('ld_note')}</th></tr></thead>
            <tbody>{s.lines.map((l) => <tr key={l.item_id}><td>{l.name}<br /><small>{l.sku} · {l.unit}</small></td><Qty v={l.expected} f={f} /><Qty v={l.on_hand} f={f} /><Qty v={l.diff} f={f} bold /><td>{note(l.item_id, l.note, t('ld_note_of', { name: l.name }))}</td></tr>)}</tbody></table></div>
          <div className="ks-form"><label>{t('ld_general')}{note('', s.general_note, t('ld_general'))}</label><p><small>{t('ld_note_hint')}</small></p></div>
          <Btn tone="primary" disabled={busy} onClick={() => setAsk(true)}>{t('ld_settle')}</Btn>
        </>)}
      {ask ? <AskSheet scope={scope} ask={{ slot: `can-hang:${id}:${s.kho}`, title: t('ld_settle'), yes: t('ld_settle'), text: t('ld_settle_ask', words), run: (key) => api.settle(quay, id, key) }} onDone={() => { setAsk(false); again(); }} onClose={() => setAsk(false)} t={t} f={f} /> : null}
    </>
  );
}

/** Ô giải trình lưu khi rời ô; lưu hỏng thì chữ còn nguyên và báo ngay dưới ô. */
function Note({ label, now, save, t, f }: { label: string; now: string; save: (x: string) => Promise<unknown> } & Pick<SectionProps, 't' | 'f'>) {
  const [text, setText] = useState(now), [kept, setKept] = useState(now), [say, setSay] = useState<{ ok: boolean; text: string } | null>(null);
  const leave = async () => {
    const x = text.trim();
    if (x === kept) return;
    try { await save(x); setKept(x); setSay({ ok: true, text: t('ld_note_saved') }); } catch (e) { setSay({ ok: false, text: cashierError(e, [], t, f).title }); }
  };
  return <><input aria-label={label} maxLength={1000} autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setSay(null); }} onBlur={() => void leave()} />{say ? <small role={say.ok ? 'status' : 'alert'}>{say.text}</small> : null}</>;
}
