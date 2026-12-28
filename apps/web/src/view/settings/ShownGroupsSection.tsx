// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — VIEW mục Nhóm hàng ở màn bán: chi nhánh nào thấy nhóm nào khi duyệt hàng theo nhóm.
import { useState } from 'react';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useShownGroups } from '../../controller/settings/useShownGroups';
import { cashierError } from '../../model/sale/errors';
import { chosenNames, type BranchGroups, type ShownGroups } from '../../model/settings/shown-groups';
import { GroupTree } from '../report/ReportFilters';
import type { SectionProps } from './SettingsPage';

export function ShownGroupsSection({ call, canEdit, t, f }: SectionProps) {
  const v = useShownGroups(call), [edit, setEdit] = useState<BranchGroups | null>(null);
  if (!v.got) return <State kind="loading" />;
  if ('error' in v.got) { const e = cashierError(v.got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={v.reload}>{t('retry')}</Btn>} />; }
  const { groups, items } = v.got.data;
  return (
    <section aria-label={t('sg_title')}>
      <p>{t('sg_intro')}</p>
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('dc_branch')}</th><th>{t('sg_groups')}</th><th /></tr></thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.branch}>
                <td>{x.branch || t('dc_no_branch')}</td>
                <td>{x.chosen.length ? chosenNames(x.chosen, groups) : t('sg_all')}</td>
                <td>{canEdit ? <Btn size="sm" onClick={() => setEdit(x)}>{t('dc_edit')}</Btn> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? null : <p><small>{t('st_read_only')}</small></p>}
      {edit ? <Editor x={edit} groups={groups} save={v.save} onClose={() => setEdit(null)} t={t} f={f} /> : null}
    </section>
  );
}

function Editor({ x, groups, save, onClose, t, f }: { x: BranchGroups; groups: ShownGroups['groups']; save: (branch: string, chosen: string[]) => Promise<void>; onClose: () => void } & Pick<SectionProps, 't' | 'f'>) {
  // nhóm đã ngừng dùng không còn trong cây: bỏ khỏi lựa chọn, nếu không máy chủ từ chối cả lần lưu
  const [chosen, setChosen] = useState<readonly string[]>(x.chosen.filter((c) => groups.some((g) => g.code === c))), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const err = error ? cashierError(error, [], t, f) : null;
  const submit = async () => { if (busy) return; setBusy(true); setError(null); try { await save(x.branch, [...chosen]); onClose(); } catch (e) { setError(e); } finally { setBusy(false); } };
  return (
    <Sheet open title={t('sg_edit_title', { branch: x.branch || t('dc_no_branch') })} onClose={onClose} error={err ? [err.title, err.hint].filter(Boolean).join('. ') : null}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={busy} onClick={() => void submit()}>{t('dc_save')}</Btn></>}>
      <GroupTree all={groups} value={chosen} onChange={setChosen} w={{ t, f }} />
      <p><small>{t('sg_hint')}</small></p>
    </Sheet>
  );
}
