// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — VIEW hộp báo cáo dùng voucher của một đợt: theo chi nhánh, lọc ngày bán. Số do máy chủ cộng.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import type { Campaign, UsageReport, VoucherAdminApi } from '../../model/voucher/admin';

export function ReportSheet({ api, row, onClose, t, f }: { api: VoucherAdminApi; row: Campaign; onClose: () => void; t: ShellT; f: Fmt }) {
  const [day, setDay] = useState({ from: '', to: '' }), [turn, setTurn] = useState(0), wrong = day.from !== '' && day.to !== '' && day.to < day.from;
  return (
    <Sheet open title={t('vr_title', { code: row.code })} onClose={onClose} footer={<Btn onClick={onClose}>{t('va_close')}</Btn>}>
      <div className="ks-filters">{(['from', 'to'] as const).map((k) => <label key={k}>{t(`vr_${k}`)}<input type="date" value={day[k]} onChange={(e) => setDay({ ...day, [k]: e.target.value })} /></label>)}</div>
      {wrong ? <p role="alert">{t('vr_order')}</p> : <Table key={turn} api={api} id={row.id} {...day} again={() => setTurn((n) => n + 1)} t={t} f={f} />}
      <p><small>{t('vr_note')}</small></p>
    </Sheet>
  );
}

function Table({ api, id, from, to, again, t, f }: { api: VoucherAdminApi; id: string; from: string; to: string; again: () => void; t: ShellT; f: Fmt }) {
  const { got } = useLoaded<UsageReport>(JSON.stringify(['bc-voucher', id, from, to]), () => api.report(id, from, to));
  if (!got) return <State kind="loading" />;
  if ('error' in got) return <p role="alert">{cashierError(got.error, [], t, f).title} <Btn size="sm" onClick={again}>{t('retry')}</Btn></p>;
  if (!got.data.branches.length) return <p>{t('vr_none')}</p>;
  return (
    <div className="ks-lines"><table aria-label={t('vr_open')}><thead><tr><th>{t('vr_branch')}</th><th>{t('vr_uses')}</th><th>{t('vr_amount')}</th><th>{t('vr_sales')}</th></tr></thead>
      <tbody>{got.data.branches.map((b) => <tr key={b.branch}><td>{b.branch}</td><td>{b.uses}</td><td>{showMoney(b.amount, f)}</td><td>{showMoney(b.sales, f)}</td></tr>)}
        <tr><td><b>{t('vr_total')}</b></td><td>{got.data.total.uses}</td><td>{showMoney(got.data.total.amount, f)}</td><td /></tr></tbody></table></div>
  );
}
