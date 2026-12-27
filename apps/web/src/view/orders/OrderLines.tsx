// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:05 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ-DON — VIEW dòng hàng của đơn đã lưu: khuyến mại từng dòng, bill Z tách riêng, nút Sang bill Z cho dòng 0đ. ADAPT open-pos@104b3075:react/src/features/orders/OrderDetailDialog.tsx:72.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import type { Orders } from '../../controller/orders/useOrders';
import { useSend } from '../../controller/useSend';
import type { OrderDetail } from '../../model/orders/api';
import { lineDiscounts, promosOf } from '../../model/orders/promos';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';
import { sendNote } from '../send-note';

type Line = OrderDetail['lines'][number];
interface P { d: OrderDetail; t: ShellT; f: Fmt }

export function OrderLines({ d, onMove, t, f }: P & { /** Không truyền = chỉ xem. */ onMove?: ((l: Line) => void) | undefined }) {
  const z = d.lines.filter((l) => l.bill_z);
  const rows = (lines: readonly Line[], move?: (l: Line) => void) => lines.map((l) => (
    <tr key={l.line_key}>
      <td>
        {l.is_gift ? <em className="ks-tag">{t('o_gift')}</em> : null}{l.name}<small>{l.sku} · {l.unit}</small>
        {lineDiscounts(d, l.line_key).map((p) => <small key={p.program_id} className="ks-order-promo">{p.name}: −{showMoney(p.discount, f)}</small>)}
        {move && sign(l.gross) === 0 ? <Btn size="sm" aria-label={t('bz_move_of', { name: l.name })} onClick={() => move(l)}>{t('bz_move')}</Btn> : null}
      </td>
      <td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.unit_price_gross, f)}</td>
      <td className="ks-num">{showMoney(l.discount_gross, f)}</td><td className="ks-num">{showMoney(l.gross, f)}</td>
    </tr>
  ));
  const head = <thead><tr><th>{t('item')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('price')}</th><th className="ks-num">{t('discount')}</th><th className="ks-num">{t('amount')}</th></tr></thead>;
  return (
    <>
      <div className="ks-lines" data-testid="order-lines"><table>{head}<tbody>{rows(d.lines.filter((l) => !l.bill_z), onMove)}</tbody></table></div>
      {z.length > 0 ? (
        <section aria-label="Bill Z">
          <h3 className="ks-sub">{t('bz_head', { code: d.z_code ?? '' })} <small>{t('bz_head_hint')}</small></h3>
          <div className="ks-lines"><table>{head}<tbody>{rows(z)}</tbody></table></div>
        </section>
      ) : null}
    </>
  );
}

/** Các chương trình đã dùng ở đơn: mã, có dùng mã giảm giá không, tổng giảm, số quà. */
export function OrderPromos({ d, t, f }: P) {
  const list = promosOf(d);
  if (list.length === 0) return null;
  return (
    <ul className="ks-by-method" aria-label={t('o_promos')}>
      {list.map((p) => (
        <li key={p.program_id}><span title={p.name}>{p.code} {p.via_coupon ? <em className="ks-tag">{t('o_by_code')}</em> : null}</span>
          <b>{[sign(p.discount) > 0 ? `−${showMoney(p.discount, f)}` : '', sign(p.gifts) > 0 ? t('o_gifts', { n: showQty(p.gifts, f) }) : ''].filter(Boolean).join(' · ')}</b></li>
      ))}
    </ul>
  );
}

export function OrderShortGifts({ d, t, f }: P) {
  const list = d.gift_shortfalls ?? [];
  if (list.length === 0) return null;
  return (
    <ul className="ks-by-method" aria-label={t('o_short')}>
      {list.map((g) => <li key={`${g.program_id}|${g.sku}|${g.unit}`}><span title={g.name}>{g.code} · {g.item_name}</span><b>{t('o_short_of', { given: showQty(g.given, f), entitled: showQty(g.entitled, f), reason: g.reason })}</b></li>)}
    </ul>
  );
}

/** Hỏi lại trước khi chuyển: việc này một chiều. Mất trả lời thì chỉ Gửi lại đúng lệnh cũ; đóng hộp thì đọc lại đơn. */
export function MoveToZ({ o, saleId, line, onEnd, t, f }: { o: Orders; saleId: string; line: { line_key: string; name: string }; onEnd: (done?: string) => void; t: ShellT; f: Fmt }) {
  const s = useSend(`${o.scope}:bill-z:${saleId}:${line.line_key}`, (_: null, key) => o.api.moveToZ(saleId, line.line_key, key), (got) => onEnd(t('bz_moved', { name: line.name, code: got.z_code ?? '' })));
  return <Confirm open title={t('bz_ask')} consequence={sendNote(s, t, f) ?? t('bz_ask_text', { name: line.name })} confirmLabel={t(s.held ? 'send_again' : 'bz_yes')} busy={s.busy || !s.ready} onCancel={() => onEnd()} onConfirm={() => void s.submit(null)} />;
}
