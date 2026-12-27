// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW hai danh sách phụ của đơn online: khách bom hàng theo số điện thoại, và đơn chờ chia cho cửa hàng (người điều phối).
import { useState } from 'react';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useOnlineWrite } from '../../controller/online/useOnline';
import { useFresh } from '../../controller/useFresh';
import type { OnlineOrder } from '../../model/online/api';
import { shortTime, sourceText } from '../../model/online/text';
import { cashierError } from '../../model/sale/errors';
import type { OlProps } from './parts';

const say = (e: unknown, { t, f }: Pick<OlProps, 't' | 'f'>) => { if (!e) return null; const x = cashierError(e, [], t, f); return [x.title, x.hint].filter(Boolean).join('. '); };
export function BomSheet({ api, onClose, t, f }: OlProps & { onClose: () => void }) {
  const x = useFresh('bom', api.bom);
  return (
    <Sheet open title={t('ol_bom_list')} onClose={onClose} error={say(x.error, { t, f })} footer={<Btn onClick={onClose}>{t('o_close')}</Btn>}>
      {!x.data ? <State kind="loading" /> : !x.data.length ? <State kind="empty" title={t('ol_bom_none')} /> : (
        <table className="bz-table"><thead><tr><th>{t('ol_phone')}</th><th>{t('ol_name')}</th><th data-num>{t('ol_bom_times')}</th><th>{t('ol_bom_last')}</th></tr></thead>
          <tbody>{x.data.map((r) => <tr key={r.phone}><td>{r.phone}</td><td>{r.customer_name || '—'}</td><td data-num><b>{r.count}</b></td><td>{r.last_code} · {shortTime(r.last_at)}{r.last_reason ? ` · ${r.last_reason}` : ''}</td></tr>)}</tbody></table>
      )}
    </Sheet>
  );
}

export function WaitingSheet({ api, onClose, onChanged, t, f }: OlProps & { onClose: () => void; onChanged: () => void }) {
  const x = useFresh('cho-chia', api.waiting), [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false);
  const w = useOnlineWrite(api, () => { x.again(); onChanged(); }), auto = x.data?.auto;
  const flip = async () => { setBusy(true); setError(null); try { await api.auto(!auto!.on); x.again(); } catch (e) { setError(e); } finally { setBusy(false); } };
  return (
    <Sheet open title={t('ol_waiting')} onClose={onClose} error={say(x.error ?? w.error ?? error, { t, f })} footer={<Btn onClick={onClose}>{t('o_close')}</Btn>}>
      {!x.data || !auto ? <State kind="loading" /> : (
        <div className="ol-form">
          <label className="ol-check"><input type="checkbox" checked={auto.on} disabled={busy} onChange={() => void flip()} /> {t('ol_auto')}</label>
          <small>{auto.on ? t('ol_auto_on', { name: auto.by_name, at: auto.at ? shortTime(auto.at) : '' }) : t('ol_auto_hint')}</small>
          {x.data.rows.length ? x.data.rows.map((o) => <Give key={o.id} o={o} branches={x.data!.branches} busy={w.busy} give={(branch) => void w.run('assign', { id: o.id, branch })} t={t} />) : <State kind="empty" title={t('ol_waiting_none')} />}
        </div>
      )}
    </Sheet>
  );
}
function Give({ o, branches, busy, give, t }: { o: OnlineOrder; branches: readonly string[]; busy: boolean; give: (b: string) => void; t: OlProps['t'] }) {
  const [b, setB] = useState(branches.includes(o.branch) ? o.branch : '');
  return (
    <section className="ol-box" data-testid={`ol-w-${o.code}`}>
      <b>{o.code} · {o.customer_name || '—'} · {o.phone}</b>
      <span>{sourceText(o, t)} · {shortTime(o.created_at)} · {o.address || t('ol_pickup')}</span>
      <span>{o.lines.map((l) => `${l.name || l.sku} × ${l.qty}`).join('; ')}</span>
      <div className="ks-chips"><select aria-label={t('ol_branch')} value={b} onChange={(e) => setB(e.target.value)}><option value="">{t('ol_pick_branch')}</option>{branches.filter(Boolean).map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <Btn tone="primary" disabled={busy || b === ''} onClick={() => give(b)}>{t('ol_give')}</Btn></div>
    </section>
  );
}
