// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW Thẻ kho chi tiết: tìm mã, tồn đầu / cuối từng kho, từng lần nhập xuất với tồn luỹ kế, mở chứng từ gốc. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/StockCardPage.tsx.
import { useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { showQty } from '../../model/sale/money';
import type { Card, CardRow, Period } from '../../model/stock/api';
import { stockHash } from '../../model/stock/route';
import { cardSheet, signQty } from '../../model/stock/rows';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { Finder } from './Finder';
import { Empty, opens, PeriodPick, Qty, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function CardTab({ v, sku, t, f }: TabProps & { sku: string }) {
  const [period, setPeriod] = useState<Period>({});
  const [doc, setDoc] = useState<CardRow | null>(null);
  const [note, setNote] = useState('');
  const r = useFresh(sku ? JSON.stringify(['the', v.branch, sku, period]) : null, () => v.api.card(v.branch, sku, period));
  const excel = () => {
    if (!r.data) return setNote(t('st_card_none'));
    setNote('');
    saveFile(sheetFile(`the-kho-chi-tiet-${sku}-${r.data.from}-${r.data.to}-${fileStamp()}`, cardSheet(r.data, (x) => dateTime(x, f), t)));
  };
  return (
    <>
      <PageHead title={t('st_tab_the')}>
        <Btn disabled={!sku || r.busy} onClick={() => { setNote(''); r.again(); }}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn onClick={excel}>{t('fund_excel')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <Finder find={(q) => v.api.find(v.branch, q)} scope={String(v.branch)} onPick={(x) => { setNote(''); location.hash = stockHash('the', x.sku); }} t={t} f={f} />
        <PeriodPick value={period} onChange={setPeriod} t={t} />
        {sku ? <span>{t('st_picked', { sku })}</span> : null}
      </div>
      {note ? <p className="st-note" role="status">{note}</p> : null}
      {!sku ? <State kind="empty" title={t('st_card_pick')} /> : !r.data ? <Waiting error={r.error} title="st_card_failed" retry={r.again} t={t} f={f} /> : <><Stale error={r.error} t={t} f={f} /><CardView c={r.data} open={setDoc} t={t} f={f} /></>}
      {doc ? <DocSheet v={v} of={doc} onClose={() => setDoc(null)} t={t} f={f} /> : null}
    </>
  );
}

function CardView({ c, open, t, f }: { c: Card; open: (r: CardRow) => void } & Pick<TabProps, 't' | 'f'>) {
  return (
    <>
      <section className="ks-card st-item" aria-label={t('st_item')}>
        <p>{t('st_sku')}: <b>{c.product.sku}</b> · {t('st_name')}: <b>{c.product.name}</b> · {t('st_unit_short')}: <b>{c.product.unit}</b></p>
        <p>{t('st_opening')}: <b data-testid="st-opening">{showQty(c.ton_dau, f)}</b> · {t('st_closing')}: <b data-testid="st-closing">{showQty(c.ton_cuoi, f)}</b></p>
        <ul aria-label={t('st_by_kho')}>{c.by_kho.map((k) => <li key={k.kho}><b>{k.kho}</b>: {t('st_kho_line', { from: showQty(k.ton_dau, f), to: showQty(k.ton_cuoi, f) })}</li>)}</ul>
      </section>
      <div className="st-table"><table aria-label={t('st_tab_the')}>
        <thead><tr>{['no', 'when', 'kho', 'doc', 'desc'].map((k) => <th key={k}>{t(`st_${k}`)}</th>)}{['in', 'out', 'running'].map((k) => <th key={k} className="ks-num">{t(`st_${k}`)}</th>)}</tr></thead>
        <tbody>
          {c.rows.length === 0 ? <Empty span={8}>{t('st_card_empty')}</Empty> : <tr><td colSpan={7}><i>{t('st_opening')}</i></td><Qty v={c.ton_dau} f={f} bold /></tr>}
          {c.rows.map((r, i) => (
            <tr key={`${r.doc_ref}|${i}`} title={t('st_open_doc')} {...opens(() => open(r))}>
              <td>{i + 1}</td><td>{dateTime(r.ngay, f)}</td><td>{r.kho}</td><td><b>{r.phieu || '-'}</b></td><td>{r.dien_giai}</td>
              <td className="ks-num">{signQty(r.nhap) > 0 ? showQty(r.nhap, f) : ''}</td><td className="ks-num">{signQty(r.xuat) > 0 ? showQty(r.xuat, f) : ''}</td><Qty v={r.ton_luy_ke} f={f} bold />
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}

function DocSheet({ v, of, onClose, t, f }: TabProps & { of: CardRow; onClose: () => void }) {
  const r = useFresh(`phieu:${of.doc_ref}`, () => v.api.document(v.branch, of.doc_ref));
  const d = r.data, who = d ? [d.khach.ten, d.khach.ma ? `(${d.khach.ma})` : '', d.khach.dt].filter(Boolean).join(' ') : '';
  return (
    <Sheet open title={d ? t('st_doc_title', { code: d.code || d.type_label }) : t('st_doc_detail')} onClose={onClose} footer={<Btn onClick={onClose}>{t('st_close')}</Btn>}>
      {!d ? <Waiting error={r.error} title="st_doc_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <p>{t('st_doc_type')}: <b>{d.type_label}</b> · {t('st_when')}: {dateTime(d.ngay, f)}</p>
          {who ? <p>{t('customer_label')}: {who}</p> : null}{d.note ? <p>{t('fund_note')}: {d.note}</p> : null}
          <div className="st-table"><table aria-label={t('st_doc_lines')}>
            <thead><tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('st_sl')}</th><th>{t('st_unit_short')}</th></tr></thead>
            <tbody>{d.items.length === 0 ? <Empty span={5}>{t('st_doc_empty')}</Empty> : d.items.map((x, i) => <tr key={i}><td>{i + 1}</td><td>{x.sku}</td><td>{x.name}</td><Qty v={x.qty} f={f} /><td>{x.unit}</td></tr>)}</tbody>
          </table></div>
        </>
      )}
    </Sheet>
  );
}
