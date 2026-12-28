// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:35 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — VIEW điểm thành viên ở màn bán: số dư, hạng, điểm sắp hết hạn, điểm đơn này sẽ tích, hộp Đổi điểm, voucher đổi điểm, dòng quà trong bảng hàng. ADAPT open-pos@104b3075:react/src/features/loyalty/LoyaltyPanel.tsx, sale/parts/SaleCustomerBlock.tsx (dòng điểm).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { isLocked } from '../../model/sale/cart';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';
import { showPoints } from '../../model/sale/points';

interface Props { s: Sale; t: ShellT; f: Fmt }

export function PointsPanel({ s, t, f }: Props) {
  const p = s.points, a = p.account, locked = isLocked(s.tab), label = p.label;
  if (p.busy) return <small role="status">{t('pt_loading')}</small>;
  if (!p.any) return null;
  const n = (v: string | number) => showPoints(v, f);
  return (
    <section className="ks-promo ks-points" aria-label={t('pt_title')}>
      <header><b>{t('pt_title')} {a ? <span className="ks-tag">{a.tier.name}</span> : null}</b>
        {p.choices.length > 0 ? <Btn size="sm" disabled={locked} onClick={p.openSheet}>{t('pt_redeem', { n: p.affordable })}</Btn> : null}</header>
      {a ? <>
        <p><span>{t('pt_have', { points: n(a.available), label })}{a.next_tier ? <small> · {t('pt_next', { points: n(a.next_tier.points), tier: a.next_tier.name })}</small> : null}</span></p>
        {a.expiring_soon ? <p className="ks-warn">{t('pt_expiring', { points: n(a.expiring_soon.points), label, date: date(new Date(a.expiring_soon.at), f) })}</p> : null}
        {p.earn ? <p className="ks-good">{t('pt_earn', { points: n(p.earn.earn), label })}{Number(p.earn.multiplier) > 1 ? ` (${t('pt_times', { n: n(p.earn.multiplier), tier: p.earn.tier })})` : ''}</p> : null}
      </> : <>
        {p.earn ? <p className="ks-good">{t('pt_expect', { points: n(p.earn.earn), label })}</p> : null}
        <small>{t(!s.tab.customer ? 'pt_no_customer' : p.failed ? 'pt_failed' : 'pt_no_code')}</small>
        {p.failed ? <Btn size="sm" onClick={p.reload}>{t('retry')}</Btn> : null}
      </>}
      {p.picked.length > 0 ? <p data-testid="points-picked">{t('pt_picked', { names: p.picked.map((c) => c.name).join(', '), points: n(p.picked.reduce((x, c) => x + c.points, 0)), label })}</p> : null}
      <RedeemProblems s={s} t={t} f={f} />
      {a?.vouchers.map((v) => (
        <p key={v.code} data-testid="point-voucher"><span><b>{v.code}</b> · {v.name}{sign(v.min_order) > 0 ? <small> · {t('pt_min_order', { amount: showMoney(v.min_order, f) })}</small> : null}</span>
          <Btn size="sm" disabled={locked || p.inUse(v.code)} aria-label={t('pt_use_of', { code: v.code })} onClick={() => p.use(v.code)}>{t(p.inUse(v.code) ? 'pt_in_use' : 'pt_use')}</Btn></p>
      ))}
      {p.open && p.choices.length > 0 ? <RedeemSheet s={s} t={t} f={f} /> : null}
    </section>
  );
}

/** Phần đã chọn mà máy chủ không nhận: bấm bỏ mới bán tiếp được. */
export function RedeemProblems({ s, t }: Props) {
  if (!s.points.problems.length) return null;
  return <div className="ks-problem" role="alert">{s.points.problems.map((x) => <p key={x.code + x.key}>{x.message}</p>)}<Btn size="sm" disabled={isLocked(s.tab)} onClick={s.points.clear}>{t('pt_drop')}</Btn></div>;
}

function RedeemSheet({ s, t, f }: Props) {
  const p = s.points, locked = isLocked(s.tab), n = (v: string | number) => showPoints(v, f);
  return (
    <Sheet open title={t('pt_redeem_title')} onClose={p.closeSheet} footer={<Btn tone="primary" onClick={p.closeSheet}>{t('pt_done')}</Btn>}>
      <div className="ks-form ks-promo" data-testid="redeem">
        <p role="status">{t('pt_balance', { name: s.tab.customer?.name ?? '', points: n(p.have), label: p.label, left: n(p.left) })}</p>
        <ul>
          {p.choices.map((c) => {
            const on = p.keys.includes(c.key), can = p.can(c.key);
            return (
              <li key={c.key} data-on={on || undefined} data-off={!can || undefined}>
                <label><input type="checkbox" checked={on} disabled={locked || !can} aria-label={c.name} onChange={() => p.toggle(c.key)} />
                  <span><b>{c.name}</b>{c.kind === 'voucher' ? <small>{t('pt_voucher')}</small> : c.item_name ? <small>{c.item_name}{c.qty > 1 ? ` × ${showQty(String(c.qty), f)}` : ''}</small> : null}</span>
                  <b>{n(c.points)} {p.label}</b></label>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}

/** Hạng · điểm đang có · điểm đơn này sẽ tích, ngay dưới ô khách. */
export function PointsLine({ s, t, f }: Props) {
  const { account: a, earn, any, label } = s.points;
  if (!a || !any) return null;
  return <p className="ks-points-line" aria-label={t('pt_title')} data-testid="points-line"><b>{a.tier.name}</b> · {t('pt_have', { points: showPoints(a.available, f), label })}{earn ? ` · ${t('pt_this', { points: showPoints(earn.earn, f) })}` : ''}</p>;
}

/** Quà đổi điểm: dòng 0đ máy chủ thêm vào báo giá, nối dưới quà khuyến mại. */
export function RedeemRows({ s, t, f }: Props) {
  return (
    <>
      {s.redeemLines.map((l) => (
        <tr key={l.line_key} data-testid="redeem-gift">
          <td /><td>{l.sku}</td><td><span className="ks-tag">{t('tag_gift')}</span><b>{l.name}</b></td><td>{showQty(l.qty, f)}</td><td>{l.unit}</td>
          <td className="ks-num">0</td><td /><td /><td /><td /><td className="ks-num"><b>0</b></td><td>—</td><td className="ks-note"><span>{t('pt_gift_row')}</span></td>
        </tr>
      ))}
    </>
  );
}
