// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW Báo cáo tồn kho: tồn từng mã × kho, lọc cột, nhóm hàng, kiểm tổng, kiểm đặc biệt, Excel. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/StockReportPage.tsx.
import { useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { cashierError } from '../../model/sale/errors';
import type { Period } from '../../model/stock/api';
import { groupsOf, rangeText, reportSheet, skuCount, specialName, specialOf, specialSheet, viewReport, type Filters, type Special } from '../../model/stock/rows';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { KhoPick, PeriodPick, Stale, Waiting } from './parts';
import { Groups, ReportTable } from './ReportTable';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function ReportTab({ v, t, f }: TabProps) {
  const r = useFresh(`ton:${v.branch}`, () => v.api.report(v.branch));
  const [kho, setKho] = useState('');
  const [groups, setGroups] = useState<readonly string[]>([]);
  const [filters, setFilters] = useState<Filters>({});
  const [period, setPeriod] = useState<Period>({});
  const [special, setSpecial] = useState<Special | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  if (!r.data) return <Waiting error={r.error} title="st_failed" retry={r.again} t={t} f={f} />;
  const all = r.data.rows, shown = groupsOf(all), picked = groups.filter((g) => shown.some((x) => x.name === g));
  const rows = viewReport(all, { kho, groups: picked, special, filters });
  const busy = running || r.busy;

  const countAll = () => { setSpecial(null); setNote(null); r.run().then(() => setNote({ text: t('st_count_all_done') }), () => { /* nuot-loi: lỗi hiện ở dòng báo số cũ */ }); };
  /** Luôn lấy mới cả tồn lẫn mã phát sinh rồi mới xuất: danh sách kiểm không được in số cũ. */
  const countSpecial = async () => {
    setRunning(true); setSpecial(null); setNote(null);
    try {
      const [now, moved] = await Promise.all([r.run(), v.api.moved(v.branch, period)]);
      const s = specialOf(moved);
      if (s.items.size === 0) return setNote({ text: t('st_special_none', { range: rangeText(s.from, s.to, t) }) });
      setSpecial(s);
      const list = viewReport(now.rows, { kho, groups: picked, special: s, filters: {} });
      if (list.length === 0) return setNote({ text: t('st_special_empty') });
      saveFile(sheetFile(specialName(s), specialSheet(list, s, t)));
    } catch (e) {
      setNote({ text: `${t('st_special_failed')} ${cashierError(e, [], t, f).title}`, bad: true });
    } finally { setRunning(false); }
  };
  const exportAll = () => { if (rows.length === 0) return setNote({ text: t('st_no_rows') }); setNote(null); saveFile(sheetFile(`bao-cao-ton-kho-${fileStamp()}`, reportSheet(rows, t))); };
  return (
    <>
      <PageHead title={t('st_tab_ton')}>
        <Btn disabled={busy} title={t('st_special_hint')} onClick={() => void countSpecial()}>{t(running ? 'st_getting' : 'st_special')}</Btn>
        <Btn disabled={busy} title={t('st_count_all_hint')} onClick={countAll}>{t('st_count_all')}</Btn>
        <Btn onClick={exportAll}>{t('st_export_all')}</Btn>
        <Btn disabled={busy} onClick={() => { setNote(null); r.again(); }}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <KhoPick khos={r.data.khos} value={kho} onChange={setKho} t={t} />
        <PeriodPick value={period} onChange={setPeriod} t={t} />
        <b data-testid="st-count">{t('st_count', { n: skuCount(rows) })}</b>
      </div>
      <Stale error={r.error} t={t} f={f} />
      {note ? <p className={note.bad ? 'ks-warn' : 'st-note'} role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null}
      {special ? (
        <div className="st-note st-special" data-testid="st-special"><span>{t('st_special_on', { n: skuCount(rows), range: rangeText(special.from, special.to, t) })}{picked.length ? ` ${t('st_special_groups')}` : ''}</span>
          <Btn size="sm" disabled={busy} onClick={() => void countSpecial()}>{t('st_special_again')}</Btn><Btn size="sm" onClick={() => setSpecial(null)}>{t('st_special_off')}</Btn></div>
      ) : null}
      <div className="st-split">
        <Groups all={shown} picked={picked} onChange={setGroups} t={t} />
        <ReportTable v={v} rows={rows} kho={kho} filters={filters} setFilters={setFilters} t={t} f={f} />
      </div>
    </>
  );
}
