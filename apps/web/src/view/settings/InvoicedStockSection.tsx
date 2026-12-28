// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — VIEW mục Tồn có hoá đơn: bật tắt từng chi nhánh, tình trạng lần lấy số gần nhất.
import { useMemo, useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { invoicedRuleApi, ruleState } from '../../model/settings/invoiced-rule';
import { AskSheet } from '../stock/AskSheet';
import { Waiting } from '../stock/parts';
import type { SectionProps } from './SettingsPage';

export function InvoicedStockSection({ call, scope, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => invoicedRuleApi(call), [call]), r = useFresh('ton-hoa-don', () => api.get());
  const [ask, setAsk] = useState<string | null>(null), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  if (!r.data) return <Waiting error={r.error} title="tz_failed" retry={r.again} t={t} f={f} />;
  const off = async (cn: string) => { setBusy(true); setBad(''); try { await api.set(cn, false, newId()); r.again(); } catch (e) { setBad(cashierError(e, [], t, f).title); } finally { setBusy(false); } };
  const name = (cn: string) => cn || t('tz_common');
  return (
    <section aria-label={t('tz_title')}>
      <p>{t('tz_intro')}</p>
      <div className="ks-lines"><table aria-label={t('tz_title')}><thead><tr><th>{t('tz_branch')}</th><th>{t('tz_state')}</th><th /></tr></thead>
        <tbody>{r.data.map((b) => (
          <tr key={b.chi_nhanh}><td>{name(b.chi_nhanh)}</td>
            <td>{t(ruleState(b), { issue: b.issue, n: b.items, at: b.asked_at ? new Date(b.asked_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '' })}{b.enabled && b.unsure > 0 ? ` ${t('tz_unsure', { n: b.unsure })}` : ''}</td>
            <td>{canEdit ? <Btn disabled={busy || r.busy} aria-label={t(b.enabled ? 'tz_turn_off_of' : 'tz_turn_on_of', { branch: name(b.chi_nhanh) })} onClick={() => { if (b.enabled) void off(b.chi_nhanh); else setAsk(b.chi_nhanh); }}>{t(b.enabled ? 'tz_turn_off' : 'tz_turn_on')}</Btn> : null}</td></tr>
        ))}</tbody></table></div>
      {bad ? <p role="alert">{bad}</p> : null}
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {ask !== null ? <AskSheet scope={scope} ask={{ slot: `ton-hoa-don:${ask}`, title: t('tz_turn_on_of', { branch: name(ask) }), yes: t('tz_turn_on'), text: t('tz_ask'), run: (key) => api.set(ask, true, key) }} onDone={() => { setAsk(null); r.again(); }} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </section>
  );
}
