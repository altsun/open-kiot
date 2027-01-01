// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 06:51 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-NKCK — VIEW nhật ký thay đổi chuyển kho 10 ngày: lọc, mở từng bản ghi, sao chép bản ghi gốc. ADAPT open-pos@104b3075:react/src/features/khoChuyen/TransferLogPage.tsx; Kiot không có HTsoft nên lọc theo chiều chuyển và không có mục dấu vết HTsoft.
import { useMemo, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { StockTransfers } from '../../controller/stock/useStockTransfers';
import { useFresh } from '../../controller/useFresh';
import { showQty, sumQty } from '../../model/sale/money';
import { diffValues, LOG_FILTERS, logMatches, transferLogApi, type LogFilter, type LogRow } from '../../model/stock/transfer-log';
import { BranchSelect } from '../fund/FundPage';
import { Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

type P = Pick<TabProps, 't' | 'f'>;
export function TransferLogTab({ v, t, f }: P & { v: StockTransfers }) {
  const api = useMemo(() => transferLogApi(v.call), [v.call]);
  const [only, setOnly] = useState<LogFilter>('all');
  const r = useFresh(`nkck:${v.branch}`, () => api.log(v.branch));
  if (!r.data) return <Waiting error={r.error} title="nk_failed" retry={r.again} t={t} f={f} />;
  const rows = r.data.rows.filter((x) => logMatches(x, only));
  return (
    <>
      <PageHead title={t('ck_tab_nhat-ky')}>
        <Btn disabled={r.busy} onClick={r.again}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <div className="ks-chips" role="group" aria-label={t('nk_filter')}>{LOG_FILTERS.map((k) => <Btn key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>{t(`nk_only_${k}`)}</Btn>)}</div>
      </div>
      <p className="st-note">{t('nk_help', { n: r.data.retention_days })}</p>
      <Stale error={r.error} t={t} f={f} />
      {rows.length === 0 ? <p className="ks-none">{only === 'all' ? t('nk_none', { n: r.data.retention_days }) : t('nk_none_filter')}</p>
        : <ol className="st-log" aria-label={t('nk_title')}>{rows.map((x) => <Entry key={`${x.transfer_ref}:${x.version}`} r={x} t={t} f={f} />)}</ol>}
    </>
  );
}

function Entry({ r, t, f }: P & { r: LogRow }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'nk_copied' | 'nk_copy_failed' | null>(null);
  const raw = JSON.stringify(r, null, 2);
  const copy = async () => { try { await navigator.clipboard.writeText(raw); setCopied('nk_copied'); } catch { setCopied('nk_copy_failed'); } };
  return (
    <li data-tone={r.tone}>
      <h3>{r.title}</h3>
      <p>{t(`bc_way_${r.direction}`)} · <b>{r.transfer_no}</b> · {t('nk_by', { who: r.by_name })} · <time dateTime={r.at}>{dateTime(r.at, f)}</time></p>
      <p>{r.detail}</p>
      <Btn size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? 'nk_less' : 'nk_more')}</Btn>
      {!open ? null : (
        <div className="st-item">
          {r.reason ? <p>{t('nk_reason')}: <b>{r.reason}</b></p> : null}
          {r.diff.length === 0 ? null : (
            <div className="st-table"><table aria-label={t('nk_changes')}><thead><tr><th>{t('nk_kind')}</th><th>{t('ck_sku')}</th><th>{t('nk_before')}</th><th>{t('nk_after')}</th></tr></thead>
              <tbody>{r.diff.map((d, i) => { const [a, b] = diffValues(d, t, f); return <tr key={i}><td>{t(`nk_k_${d.k}`)}</td><td>{d.sku}</td><td>{a}</td><td><b>{b}</b></td></tr>; })}</tbody></table></div>
          )}
          <div className="st-table"><table aria-label={t('nk_lines')}><thead><tr><th>{t('st_no')}</th><th>{t('ck_sku')}</th><th>{t('item')}</th><th>{t('unit')}</th><th className="ks-num">{t('ck_qty')}</th></tr></thead>
            <tbody>{r.lines.map((l, i) => <tr key={i}><td>{i + 1}</td><td>{l.sku}</td><td>{l.name}</td><td>{l.unit}</td><td className="ks-num">{showQty(l.qty_base, f)}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={4}>{t('st_lines_total', { n: r.lines.length })}</td><td className="ks-num">{showQty(sumQty(r.lines.map((l) => l.qty_base)), f)}</td></tr></tfoot></table></div>
          <p>{t('nk_raw')} <Btn size="sm" onClick={() => void copy()}>{t('nk_copy')}</Btn> {copied ? <span role="status">{t(copied)}</span> : null}</p>
          <pre className="st-raw">{raw}</pre>
        </div>
      )}
    </li>
  );
}
