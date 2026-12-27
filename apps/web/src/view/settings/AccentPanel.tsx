// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] P5-GD-MAU — VIEW trong mục Giao diện máy bán: màu chủ đạo tự chọn, và bảng chi nhánh nào dùng giao diện nào.
import { useState } from 'react';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { onWhite, readHex, themeReport, type ThemeReport } from '../../model/settings/theme';
import type { SectionProps } from './SettingsPage';

export function AccentPanel({ now, save, canEdit, t, f }: { now: string; save: (color: string) => Promise<void> } & Pick<SectionProps, 'canEdit' | 't' | 'f'>) {
  const [text, setText] = useState(now), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), hex = readHex(text);
  const put = async (color: string) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await save(color); setText(color); setNote({ ok: true, text: t('th_c_saved') }); } catch (e) { const x = cashierError(e, [], t, f); setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') }); } finally { setBusy(false); }
  };
  const edit = (v: string) => { setText(v); setNote(null); };
  return (
    <form className="ks-form" aria-label={t('th_c')} onSubmit={(e) => { e.preventDefault(); if (hex) void put(hex); }}>
      <h3>{t('th_c')}</h3>
      <p>{t(now ? 'th_c_now' : 'th_c_none', { color: now })}</p>
      {canEdit ? <>
        <label>{t('th_c_pick')}<input type="color" value={hex ?? '#2b5ba8'} onChange={(e) => edit(e.target.value)} /></label>
        <label>{t('th_c_code')}<input value={text} placeholder="#2b5ba8" maxLength={7} autoComplete="off" aria-invalid={(text !== '' && !hex) || undefined} onChange={(e) => edit(e.target.value)} /></label>
        {hex && onWhite(hex) < 4.5 ? <p className="ks-warn">{t('th_c_pale')}</p> : null}
        <Btn type="submit" tone="primary" disabled={busy || !hex || hex === now}>{t('th_c_save')}</Btn> <Btn disabled={busy || !now} onClick={() => void put('')}>{t('th_c_clear')}</Btn>
      </> : <p><small>{t('st_read_only')}</small></p>}
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
    </form>
  );
}

type Row = ThemeReport['rows'][number];
export function ThemeReportPanel({ call, turn, t, f }: { turn: string } & Pick<SectionProps, 'call' | 't' | 'f'>) {
  const { got } = useLoaded<ThemeReport>(`giao-dien-chi-nhanh:${turn}`, () => themeReport(call));
  if (!got) return <State kind="loading" />;
  if ('error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} />; }
  const columns: Column<Row>[] = [
    { key: 'branch', header: t('th_r_branch'), type: 'code', width: 120, value: (x) => x.branch || t('dc_no_branch') },
    { key: 'name', header: t('th_r_name'), width: 220 },
    { key: 'state', header: t('th_r_state'), width: 150, value: (x) => t(`th_s.${x.state}`), render: (x) => <Badge tone={x.state === 'changed' ? 'info' : undefined}>{t(`th_s.${x.state}`)}</Badge> },
    { key: 'theme', header: t('th_r_theme'), width: 180, value: (x) => t(`th_n.${x.theme}`) },
    { key: 'accent', header: t('th_c'), width: 130, value: (x) => x.accent, render: (x) => (x.accent ? <><span aria-hidden style={{ display: 'inline-block', width: 12, height: 12, marginRight: 6, background: x.accent }} />{x.accent}</> : null) },
  ];
  return (
    <section aria-label={t('th_r')}>
      <DataGridStyles />
      <h3>{t('th_r')}</h3>
      <p>{t('th_r_sum', { ...got.data.counts })}</p>
      <DataGrid rows={got.data.rows} columns={columns} rowKey={(x) => x.branch} storageKey="kiot.giao-dien-chi-nhanh" format={f} />
    </section>
  );
}
