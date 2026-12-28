// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] P3-2 — giỏ nhiều hoá đơn và chặn thêm hàng, hành vi theo open-pos@104b3075:react/src/features/cart/{cartLogic,stockGuard}.ts.
import { describe, expect, it } from 'vitest';
import { canLess, decimalsOf, MAX_TABS, TAB_TTL_MS, activeTab, addItem, addTab, cartScope, choosePay, closeTab, emptyCart, putAttempt, removeLine, resetTab, reviveCart, selectTab, setQty, setUnit, stepQty, type FoundItem } from '../src/model/sale/cart';
import { newAttempt } from '../src/model/sale/attempt';
import { setCustomer } from '../src/model/sale/customer';
import { addGift, setDiscount } from '../src/model/sale/manual';
import { plainQty, readSaleQty } from '../src/model/sale/money';
import { addBlock, sellable } from '../src/model/sale/stock-guard';

let n = 0;
const env = (now = 1000) => ({ now, id: () => `id${++n}` });
const SUA: FoundItem = { item_id: 'sua', sku: 'SUA', barcodes: ['893'], name: 'Sữa', tax_code: 'R08', qty_available: '10', exact: true,
  units: [{ unit: 'Hộp', ratio: '1', price_gross: '7000' }, { unit: 'Lốc', ratio: '4', price_gross: '27000' }, { unit: 'Thùng', ratio: '48', price_gross: null }] };
const lines = (s: ReturnType<typeof emptyCart>) => activeTab(s).lines.map((l) => [l.itemId, l.unit, l.qty]);
const locked = (s: ReturnType<typeof emptyCart>) => { const t = activeTab(s); return putAttempt(s, t.id, newAttempt('Q1', t, [{ method: 'TM', amount: '7000' }], '7000', env())); };

describe('P3-2 giỏ', () => {
  it('quét lại cùng mặt hàng cùng ĐVT thì cộng 1; đổi ĐVT giữ nguyên số lượng', () => {
    let s = addItem(addItem(emptyCart(env()), SUA, env()), SUA, env());
    expect(lines(s)).toEqual([['sua', 'Hộp', '2']]);
    s = setUnit(s, activeTab(s).lines[0]!.key, 'Lốc', env());
    expect(lines(s)).toEqual([['sua', 'Lốc', '2']]);
    expect(lines(addItem(s, SUA, env()))).toEqual([['sua', 'Lốc', '2'], ['sua', 'Hộp', '1']]);
  });

  it('nút bớt không xuống dưới 1, số lượng sai không vào giỏ, muốn bỏ dòng thì xoá', () => {
    let s = addItem(emptyCart(env()), SUA, env());
    const k = activeTab(s).lines[0]!.key;
    expect(stepQty(s, k, '-1', env())).toBe(s);
    for (const bad of ['0', '-1', 'abc', '']) expect(setQty(s, k, bad, env())).toBe(s);
    s = stepQty(setQty(s, k, '5', env()), k, '-1', env());
    expect(lines(s)).toEqual([['sua', 'Hộp', '4']]);
    expect(lines(removeLine(s, k, env()))).toEqual([]);
  });

  it('hoá đơn mới lấy số nhỏ nhất còn trống, tối đa 10, luôn chưa chọn hình thức', () => {
    let s = choosePay(emptyCart(env()), 'TM');
    s = addTab(addTab(s, env()), env());
    expect(s.tabs.map((t) => [t.no, t.payMethod])).toEqual([[1, 'TM'], [2, undefined], [3, undefined]]);
    s = addTab(closeTab(s, s.tabs[1]!.id, env()), env());
    expect(s.tabs.map((t) => t.no)).toEqual([1, 2, 3]);
    expect(activeTab(s).no).toBe(2);
    for (let i = 0; i < 20; i++) s = addTab(s, env());
    expect(s.tabs).toHaveLength(MAX_TABS);
  });

  it('bán xong: giỏ trống, giữ số hoá đơn, bỏ hình thức đã chọn', () => {
    const s = choosePay(addItem(addTab(emptyCart(env()), env()), SUA, env()), 'CK');
    const r = activeTab(resetTab(s, s.activeId, env()));
    expect([r.no, r.lines, r.payMethod]).toEqual([2, [], undefined]);
  });

  it('hoá đơn chờ máy chủ xác nhận: không thêm, sửa, đổi hình thức, đóng', () => {
    const s = locked(addItem(emptyCart(env()), SUA, env()));
    const k = activeTab(s).lines[0]!.key;
    for (const f of [addItem(s, SUA, env()), setQty(s, k, '9', env()), stepQty(s, k, '1', env()), setUnit(s, k, 'Lốc', env()), removeLine(s, k, env()), choosePay(s, 'CK'), closeTab(s, s.activeId, env())]) expect(f).toBe(s);
  });

  it('mở lại sau 8 giờ: bỏ giỏ cũ nhưng giữ hoá đơn chưa rõ kết quả', () => {
    const cu = locked(addItem(emptyCart(env(0)), SUA, env(0)));
    const s = addItem(addTab(cu, env(0)), SUA, env(0));
    expect(reviveCart(JSON.parse(JSON.stringify(s)), env(TAB_TTL_MS - 1)).tabs).toHaveLength(2);
    const r = reviveCart(s, env(TAB_TTL_MS));
    expect(r.tabs.map((t) => t.attempt?.key)).toEqual([cu.tabs[0]!.attempt!.key]);
    expect(r.activeId).toBe(cu.tabs[0]!.id);
    for (const hong of [null, {}, { v: 2 }, { v: 1, tabs: [null] }]) expect(activeTab(reviveCart(hong, env())).lines).toEqual([]);
  });

  it('khoá lưu tách theo đơn vị, quầy, người', () => {
    const a = { tenantId: '1', userId: 'u', quay: 'Q' };
    expect(new Set([a, { ...a, tenantId: '2' }, { ...a, userId: 'v' }, { ...a, quay: 'R' }].map(cartScope)).size).toBe(4);
  });
});

describe('P3-2 chặn thêm hàng', () => {
  const s0 = emptyCart(env());
  it('chưa khai thuế / chưa có giá ⇒ chưa bán được, kể cả khi cho bán âm', () => {
    expect(addBlock(s0, { ...SUA, tax_code: null }, false)?.code).toBe('no_tax');
    expect(addBlock(s0, { ...SUA, units: [{ unit: 'Hộp', ratio: '1', price_gross: null }] }, false)?.code).toBe('no_price');
  });

  it('mặt hàng không được bán thì chặn trước mọi lý do khác, kể cả khi đủ thuế, giá và tồn', () => {
    expect(addBlock(s0, { ...SUA, not_for_sale: true }, false)).toEqual({ code: 'not_for_sale', name: 'Sữa' });
    expect(addBlock(s0, { ...SUA, not_for_sale: true, tax_code: null, qty_available: '0' }, true)).toEqual({ code: 'not_for_sale', name: 'Sữa' });
    expect(addBlock(s0, { ...SUA, not_for_sale: false }, true)).toBeNull();
  });

  it('tính tồn đang nằm trong mọi hoá đơn, theo hệ số ĐVT', () => {
    let s = addItem(s0, SUA, env());
    s = setUnit(s, activeTab(s).lines[0]!.key, 'Lốc', env());
    s = setQty(s, activeTab(s).lines[0]!.key, '2', env()); // 8 / 10
    s = addItem(addTab(s, env()), SUA, env()); // 9 / 10
    expect(addBlock(s, SUA, true)).toBeNull();
    s = stepQty(s, activeTab(s).lines[0]!.key, '1', env()); // 10 / 10
    expect(addBlock(s, SUA, true)).toEqual({ code: 'held', name: 'Sữa', available: '10', where: [{ no: 1, qty: '8' }, { no: 2, qty: '2' }] });
    expect(addBlock(s, SUA, false)).toBeNull();
    expect(sellable(s, s.activeId, activeTab(s).lines[0]!)).toEqual({ qty: '2', heldElsewhere: '8', over: false });
    const mot = selectTab(s, s.tabs[0]!.id);
    expect(sellable(mot, mot.activeId, activeTab(mot).lines[0]!)).toEqual({ qty: '2', heldElsewhere: '2', over: false });
    s = stepQty(s, activeTab(s).lines[0]!.key, '1', env());
    expect(sellable(s, s.activeId, activeTab(s).lines[0]!).over).toBe(true);
  });

  it('hết hàng và không đủ một ĐVT', () => {
    expect(addBlock(s0, { ...SUA, qty_available: '0' }, true)?.code).toBe('out');
    expect(addBlock(s0, { ...SUA, qty_available: '3', units: [SUA.units[1]!] }, true)).toMatchObject({ code: 'short', unit: 'Lốc', available: '3' });
  });
});

describe('L1-QUET kết quả về trễ', () => {
  it('hàng, quà, khách, giảm tay vào hoá đơn đã nhắm chứ không phải hoá đơn đang mở; hoá đơn đã đóng, đã bán hoặc đang chờ thì không đổi gì', () => {
    const s1 = emptyCart(env()), id = s1.activeId;
    const gift = { unit: 'Hộp', qty: '1', reason: 'mẫu thử' };
    let s = addGift(addItem(addTab(s1, env()), SUA, env(), id), SUA, gift, env(), id);
    s = setCustomer(s, { name: 'Hoa', phone: '0900000111' }, id);
    s = setDiscount(s, s.tabs[0]!.lines[0]!.key, { kind: 'percent', value: '10' }, 'khách quen', env());
    expect(s.tabs[0]).toMatchObject({ customer: { name: 'Hoa' }, lines: [{ discount: { value: '10' } }, { gift: true }] });
    expect(activeTab(s)).toMatchObject({ no: 2, lines: [] });
    expect(activeTab(s)).not.toHaveProperty('customer');
    for (const x of [closeTab(s, id, env()), resetTab(s, id, env()), locked(selectTab(s, id))]) {
      expect(addItem(x, SUA, env(), id)).toBe(x);
      expect(addGift(x, SUA, gift, env(), id)).toBe(x);
      expect(setCustomer(x, undefined, id)).toBe(x);
    }
  });
});

describe('L1-SO-LE số lượng lẻ ở dòng bán', () => {
  const RAU: FoundItem = { ...SUA, item_id: 'rau', units: [{ unit: 'Kg', ratio: '1000', price_gross: '36000', decimal: true }, { unit: 'Bó', ratio: '500', price_gross: '18000', decimal: false }] };
  it('đọc số gõ: chấm hay phẩy đều là dấu thập phân, quá 3 chữ số lẻ hoặc ĐVT không cho lẻ thì giữ số cũ', () => {
    expect(['0,325', '0.250', '1.250', ' 2 ', '1,500', '10'].map((x) => readSaleQty(x, 3))).toEqual(['0.325', '0.25', '1.25', '2', '1.5', '10']);
    for (const x of ['0,3255', '0', '0,000', '-1', 'abc', '', '1,2,3', '1.234.567']) expect(readSaleQty(x, 3)).toBeNull();
    expect([readSaleQty('1,5', 0), readSaleQty('12', 0), readSaleQty('1.250', 0)]).toEqual([null, '12', '1250']);
    for (const v of ['0.325', '1250', '1250.5']) expect(readSaleQty(plainQty(v), 3)).toBe(v); // số đang hiện đọc lại ra đúng nó
  });
  it('bớt được khi còn hơn 1; đổi sang ĐVT chỉ bán số nguyên thì bỏ phần lẻ, tối thiểu 1, đơn giá theo ĐVT mới', () => {
    let s = addItem(emptyCart(env()), RAU, env());
    const k = activeTab(s).lines[0]!.key, line = () => activeTab(s).lines[0]!;
    expect(decimalsOf(line())).toBe(3);
    s = stepQty(setQty(s, k, '1.5', env()), k, '-1', env());
    expect([line().qty, canLess(line()), stepQty(s, k, '-1', env()) === s]).toEqual(['0.5', false, true]);
    s = setUnit(s, k, 'Bó', env());
    expect([line().unit, line().qty, decimalsOf(line())]).toEqual(['Bó', '1', 0]);
    s = setUnit(setQty(setUnit(s, k, 'Kg', env()), k, '2.75', env()), k, 'Bó', env());
    expect(line().qty).toBe('2');
    s = setUnit(s, k, 'Kg', env());
    expect(line().qty).toBe('2');
  });
});
