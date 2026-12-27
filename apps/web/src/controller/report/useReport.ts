// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — CONTROLLER của một báo cáo: khoảng ngày sai thì không hỏi máy chủ, nhớ cây nhóm hàng giữa hai lần tải, xuất Excel đủ mọi trang.
import { useEffect, useMemo, useRef, useState } from 'react';
import { reportRangeProblem } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../../model/http';
import { branchesToPick } from '../../model/fund/rules';
import { reportApi, type Got } from '../../model/report/api';
import { filterRows, gridSheet, loadAll, type Col, type Words } from '../../model/report/grid';
import type { ReportQuery } from '../../model/report/route';
import { saleApi, type Identity } from '../../model/sale/api';
import type { Filters } from '../../model/stock/rows';
import { sheetFile } from '../../model/stock/sheet';
import { useBranch } from '../fund/useFund';
import { useCounter } from '../sale/useCounter';
import { useFresh } from '../useFresh';

export function useReports(call: KeyedCall, known?: Identity) {
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  return { ...counter, call, api: useMemo(() => reportApi(call), [call]), ...useBranch(counter.who?.tenantId) };
}
export type ReportsView = ReturnType<typeof useReports>;

export type SaveNote = { text: 'bc_nothing' | 'bc_failed' } | { text: 'bc_too_many'; total: number };
export function useReport<R>(v: ReportsView, id: string, query: ReportQuery, load: (b: string | null, x: ReportQuery) => Promise<Got<R>>) {
  const problem = reportRangeProblem(query.from, query.to), key = JSON.stringify([id, v.branch, query]);
  const r = useFresh<Got<R>>(problem ? null : key, () => load(v.branch, query)), { learn } = v;
  const mustPick = r.error !== null && branchesToPick(r.error) !== null;
  useEffect(() => { if (r.error) learn(r.error); }, [r.error, learn]);
  const groups = useRef<Got<R>['groups']>(undefined);
  if (r.data?.groups) groups.current = r.data.groups;
  const [saving, setSaving] = useState(false), [said, setSaid] = useState<{ key: string; note: SaveNote } | null>(null);
  /** Báo cáo chia trang: tải lại mọi trang rồi áp ô lọc cột đang gõ. */
  const save = async (name: string, cols: readonly Col<R>[], filters: Filters, unit: string, w: Words, put: (x: ReturnType<typeof sheetFile>) => void) => {
    setSaving(true); setSaid(null);
    const say = (note: SaveNote) => setSaid({ key, note });
    try {
      const all = r.data && r.data.size === 0 ? { rows: r.data.items } : await loadAll((page) => load(v.branch, { ...query, page }));
      if ('tooMany' in all) return say({ text: 'bc_too_many', total: all.tooMany });
      const rows = filterRows(all.rows, cols, filters, w);
      if (rows.length === 0) return say({ text: 'bc_nothing' });
      put(sheetFile(name, gridSheet(cols, rows, unit, w)));
    } catch { /* nuot-loi: báo ngay trên màn, người dùng bấm xuất lại */ say({ text: 'bc_failed' }); } finally { setSaving(false); }
  };
  return { ...r, problem, mustPick, error: mustPick ? null : r.error, groups: groups.current ?? [], save, saving, note: said?.key === key ? said.note : null };
}
export type Report<R> = ReturnType<typeof useReport<R>>;
