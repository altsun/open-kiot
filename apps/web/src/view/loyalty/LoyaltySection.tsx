// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:50 AM Johnny Chu - Chu Hoàng Anh] L2-DIEM-MAN — VIEW mục Tích điểm ở Thiết lập: cài đặt, hạng, danh sách chương trình. Mỗi lần lưu là một phiên bản mới; người khác vừa sửa thì phải tải lại.
import { useMemo, useRef, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { newId } from '../../model/http';
import { loyaltyApi, withPolicy, type Content, type Policy, type Program } from '../../model/loyalty/program';
import { errorCode } from '../../model/sale/attempt';
import { cashierError } from '../../model/sale/errors';
import type { SectionProps } from '../settings/SettingsPage';
import { LoyaltySettings } from './LoyaltySettings';
import { PolicySheet } from './PolicySheet';

export function LoyaltySection({ call, quay, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => loyaltyApi(call), [call]), [turn, setTurn] = useState(0), [saved, setSaved] = useState<{ turn: number; p: Program } | null>(null), [open, setOpen] = useState<{ row: Policy | null; /** Bản đang xem lúc mở hộp: người khác sửa trong lúc đó thì máy chủ báo. */ from: Program } | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string; stale?: boolean } | null>(null), [busy, setBusy] = useState(false), sent = useRef<{ body: string; key: string } | null>(null);
  const { got } = useLoaded<Program>(JSON.stringify(['chuong-trinh-diem', turn]), () => api.get());
  const error = got && 'error' in got ? cashierError(got.error, [], t, f) : null, read = got && 'data' in got ? got.data : null;
  const now = saved?.turn === turn && (!read || saved.p.version >= read.version) ? saved.p : read;
  /** Trả về câu lỗi, hoặc null khi đã lưu. Cùng nội dung gửi lại thì cùng khoá: mất trả lời không thành sửa đè. */
  const save = async (from: Program | null, content: Content, done: string): Promise<string | null> => {
    if (!from || busy) return t('la_busy');
    const body = JSON.stringify([from.version, content]);
    if (sent.current?.body !== body) sent.current = { body, key: newId() };
    setBusy(true); setNote(null);
    try { setSaved({ turn, p: await api.save(content, from.version, sent.current.key) }); setNote({ ok: true, text: done }); return null; } catch (e) {
      const stale = errorCode(e) === 'VERSION_CONFLICT', m = cashierError(e, [], t, f), text = stale ? t('la_stale') : [m.title, m.hint].filter(Boolean).join('. ');
      setNote({ ok: false, text, stale }); return text;
    } finally { setBusy(false); }
  };
  if (error) return <State kind="error" error={{ message: error.title, hint: error.hint, code: error.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('la_reload')}</Btn>} />;
  if (!now) return <State kind="loading" />;
  const { content } = now, day = (at: string | null) => (at ? new Date(at).toLocaleDateString(f.locale, { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }) : t('la_forever'));
  const toggle = (p: Policy) => void save(now, withPolicy(content, { ...p, active: !p.active }, p.code), t(p.active ? 'la_turned_off' : 'la_turned_on', { code: p.code }));
  return (
    <section aria-label={t('la_title')}>
      <p>{t('la_intro')}</p>
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}{note.stale ? <> <Btn size="sm" onClick={() => { setNote(null); setOpen(null); setTurn((n) => n + 1); }}>{t('la_reload')}</Btn></> : null}</p> : null}
      <LoyaltySettings key={JSON.stringify([turn, content.settings, content.tiers])} content={content} canEdit={canEdit} busy={busy} onSave={(c) => void save(now, c, t('la_settings_saved'))} t={t} f={f} />
      <h3>{t('la_policies')}</h3>
      {canEdit ? <Btn tone="primary" onClick={() => { setNote(null); setOpen({ row: null, from: now }); }}>{t('la_new')}</Btn> : null}
      <div className="ks-lines"><table aria-label={t('la_policies')}><thead><tr><th>{t('la_code')}</th><th>{t('la_name')}</th><th>{t('la_kind')}</th><th>{t('la_valid')}</th><th>{t('la_state')}</th><th /></tr></thead>
        <tbody>{content.policies.length ? content.policies.map((p) => (
          <tr key={p.code}><td><b>{p.code}</b></td><td>{p.title}</td><td>{t(`la_kind.${p.kind}`)}</td><td>{p.start_at || p.end_at ? `${day(p.start_at)} – ${day(p.end_at)}` : t('la_forever')}</td><td>{t(p.active ? 'la_on' : 'la_off')}</td>
            <td>{canEdit ? <><Btn size="sm" aria-label={t('la_edit', { code: p.code })} onClick={() => { setNote(null); setOpen({ row: p, from: now }); }}>{t('la_edit_short')}</Btn> <Btn size="sm" disabled={busy} aria-label={t(p.active ? 'la_turn_off_of' : 'la_turn_on_of', { code: p.code })} onClick={() => toggle(p)}>{t(p.active ? 'la_turn_off' : 'la_turn_on')}</Btn></> : null}</td></tr>
        )) : <tr><td colSpan={6}>{t('la_none')}</td></tr>}</tbody></table></div>
      {open ? <PolicySheet call={call} quay={quay} tiers={content.tiers} row={open.row} onSave={async (p) => { const bad = await save(open.from, withPolicy(open.from.content, p, open.row?.code ?? null), t('la_saved', { code: p.code })); if (!bad) setOpen(null); return bad; }} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </section>
  );
}
