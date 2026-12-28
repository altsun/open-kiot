// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 04:17 AM Johnny Chu - Chu Hoàng Anh] L1-BANG-KM — bảng khuyến mại: vì sao chương trình không áp, giá trước và sau giảm, tồn quà (open-pos@104b3075:react/src/features/promotions/promoTable.ts)
import { describe, expect, it } from 'vitest';
import { computePromotions, type PromoInput, type PromoLine, type PromoProgram } from '../src/index.js';

const pg = (id: string, over: Partial<PromoProgram> = {}): PromoProgram => ({ id, code: `KM${id}`, name: `CT ${id}`, kind: 'percent', active: true, autoApply: true, priority: 0, startAt: null, endAt: null, branches: [], allowStack: false, rules: [{ type: 'percent', sku: 'AO', pct: '10' }], ...over });
const ln = (key: string, sku: string, qty: string, unitPrice: string, over: Partial<PromoLine> = {}): PromoLine => ({ key, sku, unit: 'Cái', unitRatio: '1', unitPrice, qty, ...over });
const run = (programs: PromoProgram[], lines: PromoLine[], over: Partial<PromoInput> = {}) => computePromotions({ programs, lines, now: { ms: 0, weekday: 1, time: '10:30', date: '2026-11-02' }, branch: 'CN01', channel: { code: 'TQ', kind: 'offline' },
  lookups: { unitRatio: (_s, u) => (u === 'Hộp' ? '10' : '1'), stock: () => '25' }, ...over });
const why = (p: Partial<PromoProgram>, lines = [ln('a', 'AO', '1', '99000')], over: Partial<PromoInput> = {}) => run([pg('1', p)], lines, over).skipped.map((x) => x.reason);

describe('L1-BANG-KM chương trình không áp', () => {
  it('nêu đúng lý do đầu tiên: lịch, sinh nhật, tổng đơn, dòng giảm tay, chưa đủ hàng', () => {
    expect(why({ schedule: { weekdays: [2] } })).toEqual(['chưa tới ngày hoặc giờ áp dụng']);
    expect(why({ schedule: { timeStart: '18:00', timeEnd: '20:00' } })).toEqual(['chưa tới ngày hoặc giờ áp dụng']);
    expect(why({ conditions: { birthday: 'day' } })).toEqual(['cần chọn khách có ngày sinh']);
    expect(why({ conditions: { birthday: 'day' } }, undefined, { customer: { code: 'K', birthday: '1990-05-06' } })).toEqual(['không trúng dịp sinh nhật của khách']);
    expect(why({ conditions: { minOrderTotal: '1000000' } })).toEqual(['tổng đơn chưa đủ 1.000.000']);
    expect(why({}, [ln('a', 'AO', '1', '99000', { excluded: true })])).toEqual(['các dòng hàng đều đã giảm tay hoặc là quà tay']);
    expect(why({}, [ln('a', 'BUT', '1', '99000')])).toEqual(['giỏ chưa đủ hàng của chương trình']);
  });
  // [2026-12-28 10:40 AM Johnny Chu - Chu Hoàng Anh] L1-BANG-KM — điều kiện hạng (R27) giữ ở cả hai đường: không áp, và nêu lý do
  it('chương trình dành cho hạng thành viên: khách ngoài hạng hoặc khách lẻ thì không áp và nêu lý do; đúng hạng thì áp, không nêu', () => {
    const vip = { conditions: { memberTiers: ['gold', 'diamond'] } }, k = (tier?: string) => ({ customer: { code: 'K', birthday: '1990-05-06', ...(tier ? { tier } : {}) } });
    for (const over of [{}, k(), k('silver')] as Partial<PromoInput>[]) {
      expect(why(vip, undefined, over)).toEqual([over.customer ? 'khách chưa đúng hạng thành viên của chương trình' : 'cần chọn khách đúng hạng thành viên']);
      expect(run([pg('1', vip)], [ln('a', 'AO', '1', '99000')], over).applied).toEqual([]);
    }
    expect(why(vip, undefined, k('gold'))).toEqual([]);
    expect(run([pg('1', vip)], [ln('a', 'AO', '1', '99000')], k('gold')).applied.map((a) => a.programId)).toEqual(['1']);
    expect(why({ kind: 'member_tier', rules: [{ type: 'member_tier', tier: 'gold', pct: '5' }] } as Partial<PromoProgram>)).toEqual([]); // ưu đãi hạng phải nhập mã
  });
  it('chương trình đang áp được, của cửa hàng khác, kênh khác, đã tắt, hết hạn hoặc phải nhập mã thì không nêu', () => {
    const no = [ln('a', 'BUT', '1', '99000')];
    expect(why({})).toEqual([]);
    for (const p of [{ branches: ['CN02'] }, { conditions: { channels: ['ZALO'] } }, { conditions: { channelKinds: ['online'] } }, { active: false }, { endAt: -1 }, { startAt: 1 }, { autoApply: false }, { kind: 'voucher' as const }]) expect(why(p, no)).toEqual([]);
  });
  it('xếp theo ưu tiên nhỏ trước, cùng ưu tiên thì chương trình mới trước', () => {
    expect(run([pg('1'), pg('2'), pg('3', { priority: -1 })], [ln('a', 'BUT', '1', '1')]).skipped).toEqual(['3', '2', '1'].map((i) => ({ programId: i, code: `KM${i}`, name: `CT ${i}`, reason: 'giỏ chưa đủ hàng của chương trình' })));
  });
});

describe('L1-BANG-KM giá và tồn của dòng', () => {
  it('giá sau giảm tròn đồng theo một ĐVT; chọn hay chưa chọn đều hiện; hai dòng cùng mã lấy ĐVT của dòng đầu', () => {
    const price = (lines: PromoLine[], over: Partial<PromoInput> = {}) => run([pg('1')], lines, over).rows.map((r) => [r.unit, r.listPrice, r.promoPrice, r.selected]);
    expect(price([ln('a', 'AO', '3', '99999')])).toEqual([['Cái', '99999', '89999', true]]);
    expect(price([ln('a', 'AO', '3', '99999')], { autoSelect: false })).toEqual([['Cái', '99999', '89999', false]]);
    expect(price([ln('a', 'AO', '1', '900000', { unit: 'Hộp', unitRatio: '10' }), ln('b', 'AO', '1', '100000')])).toEqual([['Hộp', '900000', '810000', true]]);
  });
  it('dòng quà kèm tồn theo ĐVT của quà, không có giá', () => {
    const g = pg('1', { kind: 'buy_get', rules: [{ type: 'buy_get', buy: [{ sku: 'AO', qty: '1' }], gifts: [{ sku: 'QUA', qty: 1, unit: 'Hộp' }] }] });
    const r = run([g], [ln('a', 'AO', '1', '99000')]).rows[0]!;
    expect([r.giftStock, r.listPrice, r.promoPrice]).toEqual(['2', undefined, undefined]);
  });
});
