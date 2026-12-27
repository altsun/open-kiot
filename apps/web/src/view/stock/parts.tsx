// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW phần dùng chung của nhóm màn Kho: chờ / lỗi, khoảng ngày, chọn kho, ô lọc cột, báo số cũ.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { DateInput } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { fixRange } from '../../model/fund/rules';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import type { Period } from '../../model/stock/api';
import { signQty, type Filters } from '../../model/stock/rows';

type T = { t: ShellT };
/** Chưa có số nào: đang tải, hoặc lỗi kèm nút thử lại. */
export function Waiting({ error, title, retry, t, f }: T & { error: unknown; title: string; retry: () => void; f: Fmt }) {
  if (!error) return <State kind="loading" title={t('st_loading')} />;
  const e = cashierError(error, [], t, f);
  return <State kind="error" error={{ message: t(title), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={retry}>{t('retry')}</Btn>} />;
}
/** Lấy mới hỏng mà số cũ còn trên màn: phải nói rõ là số cũ. */
export const Stale = ({ error, t, f }: T & { error: unknown; f: Fmt }) => (error ? <p className="ks-warn" role="alert">{t('st_stale')} {cashierError(error, [], t, f).title}</p> : null);

/** Chú thích khi rê chuột, nếu bộ chữ có khoá `st_<cột>_hint`. */
export const hintOf = (k: string, t: ShellT): string | undefined => { const s = t(`st_${k}_hint`); return s === `st_${k}_hint` ? undefined : s; };
export const vnToday = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export function PeriodPick({ value, onChange, t }: T & { value: Period; onChange: (p: Period) => void }) {
  const today = vnToday(), from = value.from ?? today, to = value.to ?? today;
  return (
    <>
      <label className="bz-field">{t('fund_from')}<DateInput value={from} max={today} today={today} onValueChange={(x) => { if (x) onChange(fixRange({ from: x, to })); }} /></label>
      <label className="bz-field">{t('fund_to')}<DateInput value={to} max={today} today={today} onValueChange={(x) => { if (x) onChange({ from: from > x ? x : from, to: x }); }} /></label>
      <Btn onClick={() => onChange({})}>{t('fund_quick_today')}</Btn>
    </>
  );
}
export function KhoPick({ khos, value, onChange, t }: T & { khos: readonly string[]; value: string; onChange: (k: string) => void }) {
  return khos.length < 2 ? null : (
    <label className="bz-field">{t('st_kho_pick')}<select value={value} onChange={(e) => onChange(e.target.value)}><option value="">{t('st_kho_all')}</option>{khos.map((k) => <option key={k}>{k}</option>)}</select></label>
  );
}
/** Hàng ô lọc dưới tiêu đề; cột không lọc được để ô trống. */
export function FilterRow({ cols, value, onChange, t }: T & { cols: readonly (string | null)[]; value: Filters; onChange: (f: Filters) => void }) {
  return (
    <tr className="st-filter">{cols.map((c, i) => <th key={c ?? i}>{c ? <input type="search" autoComplete="off" aria-label={t('st_filter', { col: t(`st_${c}`) })} placeholder={t('st_filter_ph')} value={value[c] ?? ''} onChange={(e) => onChange({ ...value, [c]: e.target.value })} /> : null}</th>)}</tr>
  );
}
export const Qty = ({ v, f, bold }: { v: string | null; f: Fmt; bold?: boolean }) => <td className="ks-num" data-neg={v !== null && signQty(v) < 0 ? '' : undefined}>{v === null ? '-' : bold ? <b>{showQty(v, f)}</b> : showQty(v, f)}</td>;
export const Empty = ({ span, children }: { span: number; children: ReactNode }) => <tr><td colSpan={span} className="ks-none">{children}</td></tr>;
/** Dòng bấm được bằng chuột lẫn bàn phím. */
export const opens = (go: () => void) => ({ className: 'st-open', tabIndex: 0, onClick: go, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } });
/** Dòng báo của một lần gửi (useSend): chưa rõ kết quả thì nhắc gửi lại, không hiện câu lỗi mạng. */
export const sendNote = (s: { error: unknown; held: unknown; expired: boolean }, say: (e: unknown) => string, t: ShellT, words = 'st'): string | null =>
  s.held ? t(`${words}_unsure`) : s.error ? say(s.error) : s.expired ? t(`${words}_expired`) : null;
