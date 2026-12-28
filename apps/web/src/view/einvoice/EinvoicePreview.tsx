// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:32 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — VIEW bản xem trước hoá đơn: người mua đang gõ, dòng sẽ gửi, chưa thuế, thuế, tổng. ADAPT open-pos@104b3075:react/src/features/einvoice/EinvoiceDialog.tsx:325-344. Tiền là số máy chủ tính cho từng dòng.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { previewBuyer, type Buyer, type EinvoiceLine } from '../../model/einvoice/api';
import { showMoney, showQty, sum, type Fmt } from '../../model/sale/money';

export function EinvoicePreview({ buyer, lines, t, f }: { buyer: Buyer; lines: readonly EinvoiceLine[]; t: ShellT; f: Fmt }) {
  const b = previewBuyer(buyer), money = (k: 'net' | 'tax' | 'gross') => showMoney(sum(lines.map((l) => l[k])), f);
  return (
    <section aria-label={t('ei_preview')} data-testid="einvoice-preview">
      <b>{t('ei_preview')}</b>
      <dl className="ks-ei-doc">
        <div><dt>{t('ei_f.name')}</dt><dd className={b.name === null ? 'ks-warn' : undefined}>{b.name ?? t('ei_preview_no_name')}</dd></div>
        {b.rows.map(([k, v]) => <div key={k}><dt>{t(`ei_f.${k}`)}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="ks-lines">
        <table>
          <tbody>
            {lines.map((l) => <tr key={l.line_key}><td>{l.name} × {showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.net, f)}</td></tr>)}
            {([['ei_preview_net', 'net'], ['ei_preview_vat', 'tax'], ['ei_preview_total', 'gross']] as const).map(([label, k]) => <tr key={k}><th scope="row">{t(label)}</th><td className="ks-num"><b>{money(k)}</b></td></tr>)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
