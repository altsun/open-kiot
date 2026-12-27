// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:02 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — VIEW mục Khoá sổ: mốc của từng chi nhánh, đặt hoặc bỏ kèm lý do.
import { useMemo, useState } from 'react';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { bookCloseApi, normAt, type BranchBook } from '../../model/settings/book-close';
import { AskSheet } from '../stock/AskSheet';
import type { SectionProps } from './SettingsPage';

export function BookCloseSection({ call, scope, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => bookCloseApi(call), [call]), [turn, setTurn] = useState(0), [ask, setAsk] = useState<{ x: BranchBook; at: string } | null>(null);
  const { got } = useLoaded<BranchBook[]>(`khoa-so:${turn}`, () => api.list());
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const reload = () => { setAsk(null); setTurn((n) => n + 1); };
  return (
    <section aria-label={t('ks_title')}>
      <p>{t('ks_intro')}</p>
      <div className="ks-lines"><table><thead><tr><th>{t('dc_branch')}</th><th>{t('ks_now')}</th><th>{t('ks_why')}</th>{canEdit ? <th>{t('ks_at')}</th> : null}</tr></thead>
        <tbody>{got.data.map((x) => <Row key={`${x.branch}|${x.changed_at}`} x={x} canEdit={canEdit} onAsk={(at) => setAsk({ x, at })} t={t} />)}</tbody></table></div>
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {ask ? <AskSheet scope={scope} ask={{ slot: `khoa-so:${ask.x.branch}:${ask.at}`, title: t(ask.at ? 'ks_set' : 'ks_clear'), yes: t(ask.at ? 'ks_set' : 'ks_clear'), reason: t('ks_reason'), min: 3, danger: Boolean(ask.at),
        text: t(ask.at ? 'ks_ask_set' : 'ks_ask_clear', { branch: ask.x.branch || t('dc_no_branch'), at: ask.at.replace('T', ' ') }), run: (key, reason) => api.set(ask.x.branch, { at: ask.at, reason }, key) }} onDone={reload} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </section>
  );
}

function Row({ x, canEdit, onAsk, t }: { x: BranchBook; canEdit: boolean; onAsk: (at: string) => void; t: SectionProps['t'] }) {
  const [at, setAt] = useState(x.at), name = x.branch || t('dc_no_branch');
  return (
    <tr>
      <td>{name}</td>
      <td>{x.at ? <Badge tone="warning">{t('ks_closed', { at: x.label })}</Badge> : <Badge tone="success">{t('ks_open')}</Badge>}</td>
      <td>{x.reason ? <>{x.reason}<br /><small>{x.by}</small></> : '—'}</td>
      {canEdit ? <td><input type="datetime-local" step={1} aria-label={t('ks_at_of', { branch: name })} value={at} onChange={(e) => setAt(e.target.value)} />{' '}
        <Btn size="sm" tone="primary" disabled={!at || normAt(at) === x.at} onClick={() => onAsk(normAt(at))}>{t('ks_set')}</Btn>{x.at ? <> <Btn size="sm" onClick={() => onAsk('')}>{t('ks_clear')}</Btn></> : null}</td> : null}
    </tr>
  );
}
