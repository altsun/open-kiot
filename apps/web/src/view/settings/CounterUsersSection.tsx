// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:05 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — VIEW mục Người dùng quầy: chọn quầy, bật hoặc tắt giới hạn, tìm người, cấp hoặc thu hồi.
import { useMemo, useState } from 'react';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { shopInfoApi, type ShopInfo } from '../../model/print/shop';
import { errorCode } from '../../model/sale/attempt';
import { cashierError } from '../../model/sale/errors';
import { counterUsersApi, USERS_PER_PAGE, type CounterUser, type CounterUsers } from '../../model/settings/counter-users';
import { AskSheet } from '../stock/AskSheet';
import type { SectionProps } from './SettingsPage';

/** Lấy danh sách quầy từ thông tin cửa hàng, không từ quầy mình đứng được: người vừa tự khoá mình vẫn mở lại được. */
export function CounterUsersSection(p: SectionProps) {
  const { call, quay, t, f } = p, [picked, setPicked] = useState(quay), [turn, setTurn] = useState(0);
  const { got } = useLoaded<ShopInfo>(`quay:${turn}`, () => shopInfoApi(call).get());
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const info = got.data;
  const code = info.counters.find((c) => c.code === picked)?.code ?? info.counters[0]?.code;
  if (!code) return <State kind="empty" title={t('no_counter')} />;
  return (
    <section aria-label={t('nq_title')}>
      <p>{t('nq_intro')}</p>
      <label>{t('nq_counter')} <select value={code} onChange={(e) => setPicked(e.target.value)}>{info.counters.map((c) => <option key={c.code} value={c.code}>{c.branch ? `${c.code} · ${c.branch}` : c.code}</option>)}</select></label>
      <Users key={code} {...p} quay={code} />
      {p.canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
    </section>
  );
}

function Users({ call, scope, quay, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => counterUsersApi(call), [call]), [text, setText] = useState(''), [find, setFind] = useState({ q: '', page: 1 }), [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [ask, setAsk] = useState(false), [last, setLast] = useState<CounterUsers | null>(null);
  const { got } = useLoaded<CounterUsers>(JSON.stringify([quay, find, turn]), async (stopped) => { const d = await api.list(quay, find.q, find.page); if (!stopped()) setLast(d); return d; });
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const d = got?.data ?? last; // đang đọc lại thì giữ bảng cũ, không nháy
  if (!d) return <State kind="loading" />;
  const pages = Math.max(1, Math.ceil(d.total / USERS_PER_PAGE));
  const change = async (u: CounterUser) => {
    if (busy) return;
    setBusy(u.id); setError('');
    try { await api.set(quay, u.id, !u.allowed); } catch (e) { setError(errorCode(e) === 'LAST_COUNTER_USER' ? t('nq_last') : cashierError(e, [], t, f).title); } finally { setBusy(''); setTurn((n) => n + 1); }
  };
  return (
    <>
      <p role="status"><Badge tone={d.limited ? 'warning' : 'success'}>{t(d.limited ? 'nq_on' : 'nq_off')}</Badge> {d.limited ? t('nq_on_line', { n: d.allowed }) : d.allowed ? t('nq_off_ready', { n: d.allowed }) : t('nq_off_line')}</p>
      {canEdit ? <Btn tone={d.limited ? undefined : 'primary'} disabled={!d.limited && !d.allowed} onClick={() => setAsk(true)}>{t(d.limited ? 'nq_turn_off' : 'nq_turn_on')}</Btn> : null}
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setFind({ q: text, page: 1 }); }}>
        <input type="search" aria-label={t('nq_find')} placeholder={t('nq_find')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('nq_go')}</Btn>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      <div className="ks-lines"><table aria-label={t('nq_title')} aria-busy={!got || undefined}><thead><tr><th>{t('nq_user')}</th><th>{t('nq_others')}</th><th>{t('nq_can')}</th></tr></thead>
        <tbody>{d.users.length ? d.users.map((u) => (
          <tr key={u.id}><td><b>{u.name || u.email}</b> {u.active ? null : <Badge>{t('nq_inactive')}</Badge>}<br /><small>{u.email}</small></td><td>{u.counters.filter((c) => c !== quay).join(', ') || '—'}</td>
            <td><input type="checkbox" role="switch" aria-label={t('nq_allow', { name: u.name || u.email })} checked={u.allowed} disabled={!canEdit || busy !== '' || !got} onChange={() => void change(u)} /></td></tr>
        )) : <tr><td colSpan={3}>{t('nq_none')}</td></tr>}</tbody></table></div>
      {pages > 1 ? <nav aria-label={t('nq_pages')}>{([['nq_first', 1, d.page <= 1], ['nq_prev', d.page - 1, d.page <= 1], ['nq_next', d.page + 1, d.page >= pages], ['nq_final', pages, d.page >= pages]] as const).map(([k, page, off]) => <Btn key={k} size="sm" disabled={off} onClick={() => setFind({ ...find, page })}>{t(k)}</Btn>)} <span>{t('nq_page', { page: d.page, pages, total: d.total })}</span></nav> : null}
      {ask ? <AskSheet scope={scope} ask={{ slot: `gioi-han-quay:${quay}:${!d.limited}`, title: t(d.limited ? 'nq_turn_off' : 'nq_turn_on'), text: t(d.limited ? 'nq_ask_off' : 'nq_ask_on', { quay, n: d.allowed }), yes: t(d.limited ? 'nq_turn_off' : 'nq_turn_on'), run: (key) => api.limit(quay, !d.limited, key) }} onDone={() => { setAsk(false); setTurn((n) => n + 1); }} onClose={() => setAsk(false)} t={t} f={f} /> : null}
    </>
  );
}
