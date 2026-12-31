// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — VIEW màn Sắp xếp kệ kiểm kho: trạng thái đã lưu / chưa lưu, tệp mẫu, nhập tệp, lấy mẫu chi nhánh khác, tìm, lưu, xoá cấu hình. ADAPT open-pos@104b3075:react/src/features/thietLap/ShelfLayoutPage.tsx.
import { useRef, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Confirm, Sheet } from '@bizcity/web-shell/ui-kit';
import { useShelf } from '../../controller/stock/useShelf';
import { useSettled } from '../../controller/stock/useStock';
import { useLeaveGuard } from '../../controller/stock/useUnsaved';
import { cashierError } from '../../model/sale/errors';
import { fromGroups, MAX_NAME, moveSku, parseShelves, shelf, splitShelf, templateSheet, type EditShelf } from '../../model/stock/shelf';
import { sheetFile } from '../../model/stock/sheet';
import { BookError, readBook } from '../../model/stock/workbook';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { sendNote, Stale, Waiting } from './parts';
import { ShelfList } from './ShelfList';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

interface Ask { title: string; text: string; yes: string; go: () => void }
export function ShelfTab({ v, t, f }: TabProps) {
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const k = useShelf(v, (cleared) => setNote({ text: t(cleared ? 'ke_cleared' : 'ke_saved') }));
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [search, setSearch] = useState('');
  const [ref, setRef] = useState('');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [naming, setNaming] = useState<{ title: string; go: (name: string) => void } | null>(null);
  const [moving, setMoving] = useState<{ sku: string; from: string | null } | null>(null);
  const file = useRef<HTMLInputElement>(null), found = useSettled(search, 250);
  useLeaveGuard(k.dirty, (go) => setAsk({ title: t('ke_leave'), text: t('ke_leave_text'), yes: t('ke_leave_yes'), go }));
  if (!k.stock) return <Waiting error={k.load.error} title="ke_failed" retry={k.load.again} t={t} f={f} />;
  const stock = k.stock, canEdit = Boolean(v.who?.permissions?.includes('kiot:ke-kiem-sua')), next = t('ke_default', { n: k.shelves.length + 1 }), source = ref || k.sources[0]?.chi_nhanh;
  const why = (e: unknown) => cashierError(e, [], t, f).title;
  /** Thay cả danh sách đang sửa: đang có kệ thì hỏi trước. */
  const replace = (list: EditShelf[], text: string) => {
    const go = () => { k.edit(list); setNote(text ? { text } : null); };
    if (k.shelves.length === 0) go(); else setAsk({ title: t('ke_replace'), text: t('ke_replace_text'), yes: t('ke_replace_yes'), go });
  };
  const save = (list: readonly EditShelf[]) => { setNote(null); k.save(list); }, sent = sendNote(k.send, (e) => `${t('ke_save_failed')} ${why(e)}`, t, 'ke');
  const read = async (x: File) => {
    setNote(null);
    try {
      const r = parseShelves(await readBook(new Uint8Array(await x.arrayBuffer())), stock.products, t('ke_one'), t('ke_default', { n: 1 }));
      if ('error' in r) return setNote({ text: t(`ke_file_${r.error}`), bad: true });
      setNames(new Map([...names, ...r.names]));
      replace(r.shelves, [t('ke_read', { n: r.count, m: r.shelves.length }), r.dup ? t('ke_read_dup', { n: r.dup }) : '', r.unknown ? t('ke_read_unknown', { n: r.unknown }) : '', t('ke_check_save')].filter(Boolean).join(' '));
    } catch (e) { setNote({ text: t(`ke_file_${e instanceof BookError ? e.code : 'broken'}`), bad: true }); }
  };
  const borrow = (branch: string) => k.api.from(branch).then((r) => {
    const list = r.shelves.map((s) => shelf(s.name, [...s.skus], true)), miss = list.flatMap((s) => s.skus).filter((x) => !stock.products.has(x)).length;
    replace(list, [t('ke_borrowed', { branch }), miss ? t('ke_read_unknown', { n: miss }) : '', t('ke_check_save')].filter(Boolean).join(' '));
  }, (e) => setNote({ text: `${t('ke_borrow_failed')} ${why(e)}`, bad: true }));
  return (
    <>
      <PageHead title={t('st_tab_ke')}>
        {k.dirty ? <Btn onClick={() => setAsk({ title: t('ke_drop'), text: t('ke_drop_text'), yes: t('ke_drop'), go: () => { k.drop(); setNote(null); } })}>{t('ke_drop')}</Btn> : null}
        {canEdit ? <Btn tone="primary" disabled={k.saving || !k.send.ready || !(k.dirty || k.held)} onClick={() => (k.held || k.shelves.some((s) => s.skus.length > 0) ? save(k.shelves) : setNote({ text: t('ke_nothing'), bad: true }))}>{t(k.saving ? 'fund_saving' : k.held ? 'st_again' : 'ke_save')}</Btn> : null}
      </PageHead>
      <div className="ks-filters">
        {k.dirty || k.held ? null : <BranchSelect v={v} t={t} />}
        <p className="st-note" data-testid="ke-state">
          {k.shelves.length === 0 ? t('ke_none') : t('ke_state', { shelves: k.shelves.length, on: stock.order.length - k.un.length, all: stock.order.length })}{k.shelves.length > 0 && k.un.length > 0 ? ` · ${t('ke_state_un', { n: k.un.length })}` : ''}{k.savedAt ? ` · ${t('ke_saved_at', { at: dateTime(k.savedAt, f) })}` : ''}{k.dirty ? <b> · {t('ke_dirty')}</b> : null}
        </p>
      </div>
      {!canEdit ? <p className="st-note">{t('ke_read_only')}</p> : null}
      <fieldset className="st-plain" disabled={k.held}>
      <div className="ks-filters">
        <Btn onClick={() => replace(fromGroups(stock, t('ke_no_group')), '')}>{t('ke_from_groups')}</Btn>
        <Btn onClick={() => saveFile(sheetFile('sap-xep-ke-kiem-kho', templateSheet(k.shelves, k.un, stock, [t('st_sku'), t('st_name'), t('ke_col')])))}>{t('ke_template')}</Btn>
        <Btn onClick={() => file.current?.click()}>{t('ke_import')}</Btn>
        <input ref={file} type="file" hidden accept=".xlsx,.xls,.csv" aria-label={t('ke_import_file')} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void read(x); }} />
        {source ? <><label className="bz-field">{t('ke_other')}<select value={source} onChange={(e) => setRef(e.target.value)}>{k.sources.map((s) => <option key={s.chi_nhanh} value={s.chi_nhanh}>{t('ke_other_line', { branch: s.chi_nhanh, n: s.count, m: s.shelves })}</option>)}</select></label><Btn onClick={() => void borrow(source)}>{t('ke_borrow')}</Btn></> : null}
        <Btn onClick={() => setNaming({ title: t('ke_add'), go: (name) => k.edit([...k.shelves, shelf(name, [])]) })}>{t('ke_add')}</Btn>
        <input type="search" autoComplete="off" aria-label={t('ke_search')} placeholder={t('ke_search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="ks-gap" />
        {canEdit && k.savedAt ? <Btn tone="danger" disabled={k.saving} onClick={() => setAsk({ title: t('ke_clear_ask'), text: t('ke_clear_text'), yes: t('ke_clear'), go: () => save([]) })}>{t('ke_clear')}</Btn> : null}
      </div>
      <small>{t('ke_help')}</small>
      <Stale error={k.load.error} t={t} f={f} />
      {sent ? <p className="ks-warn" role="alert">{sent}</p> : null}
      {note ? <p className={note.bad ? 'ks-warn' : 'st-note'} role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null}
      <ShelfList k={k} names={names} search={found} t={t} f={f} onMove={(sku, from) => setMoving({ sku, from })}
        onSplit={(s, sku) => setNaming({ title: t('ke_split', { sku }), go: (name) => k.edit(splitShelf(k.shelves, s.id, sku, name)) })}
        onDelete={(s) => setAsk({ title: t('ke_del', { name: s.name }), text: t('ke_del_text'), yes: t('ke_del_yes'), go: () => k.edit(k.shelves.filter((x) => x.id !== s.id)) })} />
      </fieldset>
      {ask ? <Confirm open title={ask.title} consequence={ask.text} confirmLabel={ask.yes} onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); ask.go(); }} /> : null}
      {naming ? <NameSheet title={naming.title} start={next} onClose={() => setNaming(null)} onOk={(x) => { setNaming(null); naming.go(x); }} t={t} /> : null}
      {moving ? (
        <Sheet open title={t('ke_move', { sku: moving.sku })} onClose={() => setMoving(null)} footer={<Btn onClick={() => setMoving(null)}>{t('cancel')}</Btn>}>
          <p>{t('ke_move_text')}</p><div className="st-moves">{k.shelves.filter((s) => s.id !== moving.from).map((s) => <Btn key={s.id} onClick={() => { k.edit(moveSku(k.shelves, moving.sku, s.id)); setMoving(null); }}>{s.name}</Btn>)}</div>
        </Sheet>
      ) : null}
    </>
  );
}
function NameSheet({ title, start, onOk, onClose, t }: { title: string; start: string; onOk: (name: string) => void; onClose: () => void } & Pick<TabProps, 't'>) {
  const [name, setName] = useState(start);
  return (
    <Sheet open title={title} onClose={onClose} footer={<><Btn onClick={onClose}>{t('cancel')}</Btn><Btn type="submit" form="st-ke" tone="primary">{t('ke_ok')}</Btn></>}>
      <form id="st-ke" className="ks-form ks-text" onSubmit={(e) => { e.preventDefault(); onOk(name.trim() || start); }}><label>{t('ke_name_new')}<input autoFocus maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} /></label></form>
    </Sheet>
  );
}
