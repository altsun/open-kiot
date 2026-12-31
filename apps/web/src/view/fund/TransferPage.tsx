// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — VIEW màn Phiếu chuyển tiền: phiếu của chi nhánh (gửi hoặc nhận), xem chi tiết, mở form lập / sửa. ADAPT open-pos@104b3075:react/src/features/quy/MoneyTransferPage.tsx trên DataGrid của lõi.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date, dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useTransfers, type Transfers } from '../../controller/fund/useTransfers';
import { useSaleT } from '../../i18n/sale';
import type { Transfer } from '../../model/fund/transfer-api';
import { NEW_TRANSFER_HASH, TRANSFER_HASH, editTransferHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { BranchPick, BranchSelect } from './FundPage';
import { TransferSheet } from './TransferSheet';
import { PageHead } from '../shell/PageHead';

export function TransferPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useTransfers(call, hash, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={v} here="transfer" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => <main className="ks-orders ks-fund"><DataGridStyles /><FilterKitStyles /><Page v={v} t={t} f={f} /></main>}
    </CounterFrame>
  );
}

function Page({ v, t, f }: { v: Transfers; t: ShellT; f: Fmt }) {
  const [view, setView] = useState<Transfer | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  if (v.mustPick) return <BranchPick v={v} t={t} />;
  if (!v.data) {
    if (!v.error) return <State kind="loading" title={t('ct_loading')} />;
    const e = cashierError(v.error, [], t, f);
    return <State kind="error" error={{ message: t('ct_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={v.refresh}>{t('retry')}</Btn>} />;
  }
  const { rows, total, catalog_ready } = v.data, canWrite = Boolean(v.who?.permissions?.includes('kiot:quy-ghi'));
  const columns: Column<Transfer>[] = [
    { key: 'transfer_no', header: t('ct_no'), type: 'code', width: 160 },
    { key: 'from_label', header: t('ct_from'), width: 180 },
    { key: 'to_label', header: t('ct_to'), width: 180 },
    { key: 'from_bank_label', header: t('ct_from_bank_col'), width: 150 },
    { key: 'to_bank_label', header: t('ct_to_bank_col'), width: 150 },
    { key: 'amount', header: t('ct_amount'), type: 'money', width: 120, value: (x) => Number(x.amount), render: (x) => <b>{showMoney(x.amount, f)}</b> },
    { key: 'status', header: t('ct_status'), width: 170, value: (x) => t(`ct_${x.status}`), render: (x) => <b data-tone={x.status === 'confirmed' ? 'good' : 'wait'}>{t(`ct_${x.status}`)}</b> },
    { key: 'transfer_date', header: t('ct_date'), width: 110, value: (x) => date(x.transfer_date, f) },
    ...(canWrite ? [{ key: 'act', header: t('ct_act'), width: 80, value: () => '', render: (x: Transfer) => (x.can_edit ? <Btn aria-label={t('ct_edit_one', { code: x.transfer_no })} onClick={(e) => { e.stopPropagation(); location.hash = editTransferHash(x.transfer_ref); }}>{t('ct_edit')}</Btn> : null) }] : []),
  ];
  const back = () => { location.hash = TRANSFER_HASH; };
  return (
    <>
      <PageHead title={t('transfer')}>
        <Btn disabled={v.busy} onClick={v.refresh}>{t(v.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        {canWrite ? <Btn tone="primary" onClick={() => { setSaved(null); location.hash = NEW_TRANSFER_HASH; }}>{t('ct_new')}</Btn> : null}
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <small>{t('ct_hint')}</small>
      </div>
      {v.data.chi_nhanh ? null : <p className="ks-warn" role="alert">{t('ct_no_branch')}</p>}
      {catalog_ready ? null : <p className="ks-warn" role="alert">{t('ct_no_catalog')}</p>}
      {saved ? <p className="ks-ok" role="status">{saved}</p> : null}
      {rows.length === 0 ? <State kind="empty" title={t('ct_none')} /> : <DataGrid rows={rows} columns={columns} rowKey={(x) => x.transfer_ref} storageKey="kiot.chuyen-tien" format={f} onRowClick={setView} />}
      {rows.length > 0 ? <small>{t('ct_count', { n: rows.length, total })}</small> : null}
      {view ? <Detail x={view} me={v.who} onClose={() => setView(null)} t={t} f={f} /> : null}
      {v.formOpen && canWrite ? <TransferSheet v={v} onClose={back} onSaved={(x, edited) => { setSaved(t(edited ? 'ct_updated' : 'ct_created', { code: x.transfer_no })); back(); v.refresh(); }} t={t} f={f} /> : null}
    </>
  );
}

function Detail({ x, me, onClose, t, f }: { x: Transfer; me: Identity | null | undefined; onClose: () => void; t: ShellT; f: Fmt }) {
  const rows: [string, string][] = [
    ['ct_from', x.from_label], ['ct_from_bank', x.from_bank_label], ...(x.quay && !x.from_bank ? [['ct_till', x.quay] as [string, string]] : []), ['ct_to', x.to_label], ['ct_to_bank', x.to_bank_label],
    ['ct_amount', `${showMoney(x.amount, f)}đ`], ['ct_date', date(x.transfer_date, f)], ['ct_shift', x.shift], ['ct_reason', x.reason_code], ['ct_recv_reason', x.recv_reason_code],
    ['ct_no', x.transfer_no], ['ct_status', t(`ct_${x.status}`)], ['ct_staff', x.created_by === `user:${me?.userId}` ? me!.userName : x.created_by], ['fund_note', x.description],
    ...(x.confirmed_at ? [['ct_confirmed_by', x.confirmed_by ?? ''], ['ct_confirmed_at', dateTime(x.confirmed_at, f)]] as [string, string][] : []),
  ];
  return (
    <Sheet open title={t('ct_detail')} onClose={onClose} footer={<Btn onClick={onClose}>{t('o_close')}</Btn>}>
      <dl className="ks-facts">{rows.map(([k, val]) => <div key={k}><dt>{t(k)}</dt><dd>{val || '—'}</dd></div>)}</dl>
    </Sheet>
  );
}
