// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — VIEW hộp khai một loại voucher giấy. Mã loại không đổi sau khi lập: đơn đã bán ghi theo mã này.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { paperBody, paperForm, type PaperAdminApi, type PaperBody, type PaperType } from '../../model/voucher/paper-admin';

interface Props { api: PaperAdminApi; row: PaperType | null; onSaved: (r: PaperType) => void; onClose: () => void; t: ShellT; f: Fmt }

export function PaperSheet({ api, row, onSaved, onClose, t, f }: Props) {
  const [x, setX] = useState<PaperBody>(() => paperForm(row)), [key, setKey] = useState(newId), [busy, setBusy] = useState(false), [say, setSay] = useState('');
  const set = (p: Partial<PaperBody>) => { setX((v) => ({ ...v, ...p })); setKey(newId()); setSay(''); };
  const save = async () => {
    const r = paperBody(x, f);
    if (busy) return;
    if ('bad' in r) return setSay(t(`vg_bad.${r.bad}`));
    setBusy(true);
    try { onSaved(await api.save(r.body, row?.id, key)); } catch (e) { const m = cashierError(e, [], t, f); setSay([m.title, m.hint].filter(Boolean).join('. ')); setBusy(false); }
  };
  const text = (k: 'ma' | 'ten' | 'menh_gia' | 'hinh_thuc_kt' | 'chi_nhanh', label: string, max: number, lock = false) =>
    <label>{label}<input value={x[k]} maxLength={max} disabled={lock} autoComplete="off" onChange={(e) => set({ [k]: e.target.value })} /></label>;
  return (
    <Sheet open title={row ? t('vg_edit', { name: row.ten }) : t('vg_new')} onClose={onClose} footer={<><Btn onClick={onClose}>{t('va_close')}</Btn><Btn tone="primary" disabled={busy} onClick={() => void save()}>{t('dc_save')}</Btn></>}>
      <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {text('ma', t('vg_code'), 20, row !== null)}{text('ten', t('vg_name'), 120)}{text('menh_gia', t('vg_value'), 20)}
        {text('hinh_thuc_kt', t('vg_method'), 32)}{text('chi_nhanh', t('vg_branch'), 20)}
        <label><span><input type="checkbox" checked={x.dang_dung} onChange={(e) => set({ dang_dung: e.target.checked })} /> {t('vg_on')}</span></label>
        {say ? <p role="alert">{say}</p> : null}
      </form>
    </Sheet>
  );
}
