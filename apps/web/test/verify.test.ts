// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:45 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — kiểm giỏ trước khi thu tiền. Tình huống lấy từ open-pos@104b3075:react/packages/pos-core/src/verify.test.ts.
import { describe, expect, it } from 'vitest';
import { newAttempt } from '../src/model/sale/attempt';
import { activeTab, addItem, addTab, emptyCart, putAttempt, selectTab, setQty, setUnit, type CartState, type FoundItem, type SaleUnit } from '../src/model/sale/cart';
import { addGift } from '../src/model/sale/manual';
import { seePrices } from '../src/model/sale/reprice';
import { hasIssue, verifyCart } from '../src/model/sale/verify';

let n = 0;
const env = { now: 1, id: () => `k${++n}` };
const SUA = (x: Partial<FoundItem> = {}): FoundItem => ({ item_id: 'sua', sku: 'SUA', barcodes: [], name: 'Sữa', tax_code: 'R08', qty_available: '100',
  units: [{ unit: 'Lon', ratio: '1', price_gross: '6500' }, { unit: 'Lốc', ratio: '4', price_gross: '26000' }, { unit: 'Thùng', ratio: '24', price_gross: '150000' }], ...x });
const cart = (unit: string, qty: string): CartState => {
  const s = addItem(emptyCart(env), SUA(), env), k = activeTab(s).lines[0]!.key;
  const t = setQty(setUnit(s, k, unit, env), k, qty, env);
  return seePrices(t, t.activeId, [{ line_key: k, unit, unit_price_gross: SUA().units.find((u) => u.unit === unit)!.price_gross!, tax_code: 'R08' }]).state;
};
const run = (s: CartState, f: FoundItem[], enforce = true) => {
  const { state, report } = verifyCart(s, s.activeId, f, enforce);
  return { lines: activeTab(state).lines.map((l) => [l.unit, l.qty]), changes: report.changes.map((c) => [c.code, c.params]), blockers: report.blockers.map((c) => [c.code, c.params]) };
};

describe('L1-KIEM-GIO kiểm giỏ', () => {
  it('không có gì đổi thì im lặng', () => {
    const s = cart('Lốc', '2'), r = verifyCart(s, s.activeId, [SUA()], true);
    expect(hasIssue(r.report)).toBe(false);
    expect(activeTab(r.state).lines).toEqual(activeTab(s).lines);
  });
  it('hết hàng, bị hoá đơn khác giữ hết, dòng trùng ăn hết tồn: chặn và nói đúng lý do', () => {
    const s = cart('Lốc', '2');
    expect(run(s, [SUA({ qty_available: '0' })]).blockers).toEqual([['out', {}]]);
    const two = addItem(addTab(s, env), SUA(), env);
    expect(run(two, [SUA({ qty_available: '8' })]).blockers).toEqual([['held_tabs', { stock: '8', held: '8' }]]);
    const same = addGift(cart('Lốc', '2'), SUA(), { unit: 'Lốc', qty: '2', reason: 'mẫu' }, env);
    expect(run(same, [SUA({ qty_available: '8' })]).blockers[0]).toEqual(['held_same', { stock: '8', need: '16' }]);
  });
  it('một thùng mà tồn còn 3 lon thì bán 3 lon; tồn 35 thì xuống lốc, lấy số lốc nguyên còn đủ', () => {
    const a = run(cart('Thùng', '1'), [SUA({ qty_available: '3' })]);
    expect([a.lines, a.blockers]).toEqual([[['Lon', '3']], []]);
    expect(a.changes).toEqual([['unit_down', { stock: '3', from: 'Thùng', to: 'Lon' }]]);
    expect(run(cart('Thùng', '2'), [SUA({ qty_available: '23' })]).lines).toEqual([['Lốc', '5']]);
  });
  it('kẹp số lượng theo tồn, chỉ lấy số ĐVT nguyên; không đủ một ĐVT nhỏ nhất thì chặn', () => {
    const r = run(cart('Lốc', '5'), [SUA({ qty_available: '10' })]);
    expect(r).toMatchObject({ lines: [['Lốc', '2']], changes: [['qty_down', { from: '5', to: '2', unit: 'Lốc', stock: '10' }]] });
    expect(run(cart('Lốc', '1'), [SUA({ qty_available: '3', units: [SUA().units[1]!] })]).blockers).toEqual([['short', { stock: '3', unit: 'Lốc' }]]);
  });
  it('đổi giá, đổi thuế: báo cũ và mới; ĐVT mất khỏi bảng giá thì chuyển ĐVT bán chính, giữ lượng gốc', () => {
    expect(run(cart('Lốc', '1'), [SUA({ tax_code: 'R10', units: [SUA().units[0]!, { unit: 'Lốc', ratio: '4', price_gross: '27000' }] })]).changes)
      .toEqual([['price', { from: '26000', to: '27000', unit: 'Lốc' }], ['tax', { from: 'R08', to: 'R10' }]]);
    const gone = run(cart('Lốc', '2'), [SUA({ units: [SUA().units[0]!] })]);
    expect(gone).toMatchObject({ lines: [['Lon', '8']], changes: [['unit_gone', { from: 'Lốc', qty: '8', to: 'Lon' }]] });
  });
  it('ĐVT mất mà ĐVT bán chính không chia đúng lượng gốc thì lấy ĐVT lớn nhất chia đúng; không bao giờ tăng hay giảm lượng gốc', () => {
    const [lon, loc, thung] = SUA().units as [SaleUnit, SaleUnit, SaleUnit], hop: SaleUnit = { unit: 'Hộp', ratio: '2', price_gross: '13000' };
    const doi = (units: SaleUnit[], qty: string) => { const s = cart('Lốc', qty), r = run(s, [SUA({ units })]); return [r.lines, r.changes.map((c) => c[0])]; };
    expect(doi([thung, lon], '6')).toEqual([[['Thùng', '1']], ['unit_gone']]);
    expect(doi([thung, lon], '2')).toEqual([[['Lon', '8']], ['unit_gone']]);
    expect(doi([thung, lon, hop], '2')).toEqual([[['Hộp', '4']], ['unit_gone']]);
    expect(doi([thung, lon, { ...hop, price_gross: null }], '2')).toEqual([[['Lon', '8']], ['unit_gone']]);
    expect(doi([{ ...lon, unit: 'Kg', ratio: '10', decimal: true }, lon], '2')).toEqual([[['Kg', '0.8']], ['unit_gone']]);
    expect(loc.ratio).toBe('4');
  });
  it('hàng bán giá 0 (nội bộ, không gửi thuế): không chặn vì giá, vẫn kẹp theo tồn và chặn khi hết', () => {
    const o = (qty_available: string) => SUA({ qty_available, units: SUA().units.map((u) => ({ ...u, price_gross: '0' })) });
    const s = cart('Lon', '5');
    expect(run(s, [o('100')])).toMatchObject({ lines: [['Lon', '5']], blockers: [] });
    expect(run(s, [o('3')])).toMatchObject({ lines: [['Lon', '3']], blockers: [] });
    expect(run(s, [o('0')]).blockers).toEqual([['out', {}]]);
  });
  it('chỉ báo đổi giá khi vẫn cùng ĐVT và chênh từ 1đ; hạ ĐVT thì không báo giá', () => {
    const gia = (price_gross: string, qty_available = '100') => run(cart('Lốc', '1'), [SUA({ qty_available, units: [SUA().units[0]!, { unit: 'Lốc', ratio: '4', price_gross }] })]).changes.map((c) => c[0]);
    expect([gia('26000.00'), gia('26000.9'), gia('25999.5'), gia('26001'), gia('25999')]).toEqual([[], [], [], ['price'], ['price']]);
    expect(gia('27000', '3')).toEqual(['unit_down']);
  });
  it('báo giá lại đã mang thuế mới thì lần kiểm giỏ vẫn báo thuế cũ và mới, đúng một lần', () => {
    const s = cart('Lốc', '1'), key = activeTab(s).lines[0]!.key;
    const quoted = seePrices(s, s.activeId, [{ line_key: key, unit: 'Lốc', unit_price_gross: '27000', tax_code: 'R10' }]).state; // câu đổi giá đã báo ở lần báo giá này
    const moi = SUA({ tax_code: 'R10', units: [{ unit: 'Lốc', ratio: '4', price_gross: '27000' }] }), first = verifyCart(quoted, s.activeId, [moi], true);
    expect(first.report.changes.map((c) => [c.code, c.params])).toEqual([['tax', { from: 'R08', to: 'R10' }]]);
    expect(hasIssue(verifyCart(first.state, s.activeId, [moi], true).report)).toBe(false);
  });
  it('mất thuế suất, mất giá, ngừng bán: chặn', () => {
    const s = cart('Lốc', '1');
    expect(run(s, [SUA({ tax_code: null })]).blockers).toEqual([['no_tax', {}]]);
    expect(run(s, [SUA({ units: SUA().units.map((u) => ({ ...u, price_gross: null })) })]).blockers).toEqual([['no_price', { unit: 'Lốc' }]]);
    expect(run(s, []).blockers).toEqual([['gone', {}]]);
  });
  it('cửa hàng cho bán âm thì không xét tồn, vẫn xét giá và thuế', () => {
    expect(run(cart('Lốc', '50'), [SUA({ qty_available: '-3' })], false)).toEqual({ lines: [['Lốc', '50']], changes: [], blockers: [] });
    expect(run(cart('Lốc', '50'), [SUA({ qty_available: '0', tax_code: null })], false).blockers).toEqual([['no_tax', {}]]);
  });
  it('hoá đơn đang chờ xác nhận không bị đụng tới; hoá đơn khác giữ nguyên', () => {
    const s = cart('Lốc', '5'), busy = putAttempt(s, s.activeId, newAttempt('Q', activeTab(s), [], '1', env));
    expect(verifyCart(busy, busy.activeId, [SUA({ qty_available: '1' })], true)).toEqual({ state: busy, report: { changes: [], blockers: [] } });
    const two = addItem(addTab(s, env), SUA(), env), back = selectTab(two, s.activeId);
    expect(verifyCart(back, s.activeId, [SUA({ qty_available: '9' })], true).state.tabs[1]).toEqual(back.tabs[1]);
  });
  it('mọi giỏ, mọi mức tồn: sau khi tự sửa, tổng lượng gốc của hoá đơn không vượt tồn trừ phần hoá đơn khác giữ, hoặc có lý do chặn', () => {
    let x = 11;
    const rnd = (k: number) => (x = (x * 1103515245 + 12345) % 2147483648) % k, R: Record<string, number> = { Lon: 1, 'Lốc': 4, 'Thùng': 24 };
    for (let i = 0; i < 400; i++) {
      let s = cart(Object.keys(R)[rnd(3)]!, String(1 + rnd(6)));
      if (rnd(2)) s = addGift(s, SUA(), { unit: Object.keys(R)[rnd(3)]!, qty: String(1 + rnd(4)), reason: 'x' }, env);
      const held = rnd(3); if (held) { s = addTab(s, env); s = addItem(s, SUA(), env); s = selectTab(s, s.tabs[0]!.id); }
      const stock = rnd(90), { state, report } = verifyCart(s, s.activeId, [SUA({ qty_available: String(stock) })], true);
      const need = activeTab(state).lines.reduce((t, l) => t + Number(l.qty) * R[l.unit]!, 0);
      if (report.blockers.length === 0) expect(need).toBeLessThanOrEqual(stock - (held ? 1 : 0));
      expect(activeTab(state).lines.every((l) => Number.isInteger(Number(l.qty)) && Number(l.qty) > 0)).toBe(true);
    }
  });
});

describe('L1-SO-LE kiểm giỏ có dòng số lẻ', () => {
  const RAU = (stock: string, decimal = true): FoundItem => ({ item_id: 'rau', sku: 'RAU', barcodes: [], name: 'Rau', tax_code: 'R08', qty_available: stock, units: [{ unit: 'Gam', ratio: '1', price_gross: '25', decimal }, { unit: 'Kg', ratio: '1000', price_gross: '25000', decimal }] });
  const kg = (qty: string) => { const s = addItem(emptyCart(env), RAU('9000'), env), k = activeTab(s).lines[0]!.key; return setQty(setUnit(s, k, 'Kg', env), k, qty, env); };
  it('kẹp theo tồn tới 3 chữ số lẻ, không hạ ĐVT; dòng số nguyên vẫn hạ ĐVT như cũ', () => {
    expect(run(kg('0.3'), [RAU('250')])).toEqual({ lines: [['Kg', '0.25']], changes: [['qty_down', { from: '0.3', to: '0.25', unit: 'Kg', stock: '250' }]], blockers: [] });
    expect(run(kg('2.5'), [RAU('1234.9')]).lines).toEqual([['Kg', '1.234']]); // làm tròn xuống, không vượt tồn
    expect(run(kg('1'), [RAU('250')])).toMatchObject({ lines: [['Gam', '250']], changes: [['unit_down', {}]] });
    expect(run(kg('0.3'), [RAU('0.4')])).toMatchObject({ changes: [], blockers: [['short', { stock: '0.4', unit: 'Kg' }]] });
  });
  it('cửa hàng vừa tắt bán số lẻ thì dòng đang lẻ về số nguyên, tối thiểu 1, và báo cho thu ngân', () => {
    expect(run(kg('2.7'), [RAU('9000', false)])).toEqual({ lines: [['Kg', '2']], changes: [['whole', { from: '2.7', to: '2', unit: 'Kg' }]], blockers: [] });
    expect(run(kg('0.3'), [RAU('9000', false)]).lines).toEqual([['Kg', '1']]);
    expect(run(kg('0.3'), [RAU('9000')])).toEqual({ lines: [['Kg', '0.3']], changes: [], blockers: [] });
  });
});
