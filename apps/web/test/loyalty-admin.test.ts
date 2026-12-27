// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:53 AM Johnny Chu - Chu Hoàng Anh] L2-DIEM-MAN — phiếu khai chương trình điểm: mở ra lưu lại không đổi gì, đọc số kiểu Việt, ngày theo giờ Việt Nam, trùng mã không ghi đè.
import { describe, expect, it } from 'vitest';
import type { KeyedCall } from '../src/model/http';
import { loyaltyApi, newLevel, newPolicy, newReward, policyBody, policyForm, settingsBody, settingsForm, whole, withPolicy, type Content, type Policy, type PolicyForm, type RewardForm } from '../src/model/loyalty/program';

const F = { locale: 'vi' }, ok: PolicyForm = { ...newPolicy(), code: 'TD1', title: 'Tích theo tiền' };
const body = (p: Partial<PolicyForm> = {}) => policyBody({ ...ok, ...p }, F), bad = (p: Partial<PolicyForm>) => { const r = body(p); return 'bad' in r ? r.bad : 'được'; }, policy = (p: Partial<PolicyForm>) => (body(p) as { policy: Policy }).policy;
const qua = (p: Partial<RewardForm>) => bad({ kind: 'gift', rewards: [{ ...newReward(), code: 'Q1', name: 'Gấu', points: '100', ...p }] });

const day: Policy = {
  code: 'DD1', title: 'Đổi điểm', kind: 'voucher', active: false, priority: 5, start_at: '2026-12-01T08:30:00+07:00', end_at: '2026-12-31T16:59:59Z', branches: ['CN1', 'CN2'], min_order: '1500000.5', max_points: 0, keep_days: 365, earn_rate: '1.5', earn_unit: '10000', multiplier: '1.25',
  items: [{ item_id: 'A', points: '2.5' }], levels: [{ min_amount: '0', points: 5 }, { min_amount: '1000000', points: 1200 }],
  rewards: [{ code: 'V50', name: 'Voucher 50', active: false, start_at: null, end_at: '2026-12-30T17:30:00Z', points: 1000, tier_points: { vang: 0, bac: 1500 }, min_tier: 'bac', item_id: '', qty: 2, discount_type: 'percent', discount_value: '12.5', max_discount: '50000', min_order: '200000', use_days: 30 }],
};

describe('L2-DIEM-MAN phiếu khai chương trình điểm', () => {
  it('mở chương trình cũ rồi lưu lại không đổi gì, kể cả giờ bắt đầu lẻ và điểm riêng từng hạng', () => {
    expect(policyBody(policyForm(day, F), F)).toEqual({ policy: day });
    expect(policyForm(day, F)).toMatchObject({ from: '2026-12-01', to: '2026-12-31', rewards: [{ to: '2026-12-31' }] }); // 17:30Z là ngày hôm sau ở Việt Nam
  });
  it('ngày mới tính trọn ngày theo giờ Việt Nam; bỏ ngày là không hạn', () => {
    expect(policy({ from: '2027-01-01', to: '2027-01-31' })).toMatchObject({ start_at: '2027-01-01T00:00:00+07:00', end_at: '2027-01-31T23:59:59+07:00' });
    expect(policyBody({ ...policyForm(day, F), from: '', to: '2027-01-01' }, F)).toMatchObject({ policy: { start_at: null, end_at: '2027-01-01T23:59:59+07:00' } });
  });
  it('ô để trống thành mặc định; số gõ kiểu Việt đọc đúng; mức đơn xếp tăng dần vì mức sau ghi đè mức trước', () => {
    expect(policy({ earn_unit: '10.000', earn_rate: '1,5', branches: 'cn1, CN2 cn1' })).toMatchObject({ kind: 'amount', priority: 100, earn_unit: '10000', earn_rate: '1.5', min_order: '0', max_points: 0, keep_days: 0, branches: ['CN1', 'CN2'], items: [], levels: [], rewards: [] });
    expect(policy({ kind: 'bonus', levels: [{ ...newLevel(), min_amount: '2.000.000', points: '50' }, { ...newLevel(), min_amount: '500.000', points: '10' }] }).levels).toEqual([{ min_amount: '500000', points: 10 }, { min_amount: '2000000', points: 50 }]);
  });
  it('chỉ đúng ô đầu tiên không đọc được', () => {
    expect([bad({ code: 'Tết' }), bad({ title: ' ' }), bad({ priority: 'x' }), bad({ min_order: 'x' }), bad({ max_points: '1,5' }), bad({ keep_days: '36501' }), bad({ earn_rate: '' }), bad({ items: [{ item_id: 'A', points: '' }] }), bad({ levels: [{ ...newLevel(), points: '1,5' }] })])
      .toEqual(['code', 'title', 'priority', 'min', 'max', 'days', 'rate', 'points', 'points']);
    expect([qua({}), qua({ code: '' }), qua({ name: '' }), qua({ points: '1,5' }), qua({ tier_points: { bac: 'x' } }), qua({ qty: '0' }), qua({ qty: '1001' }), qua({ discount_value: 'x' }), qua({ min_order: 'x' }), qua({ use_days: 'x' })])
      .toEqual(['được', 'r_code', 'r_name', 'r_points', 'r_points', 'r_qty', 'r_qty', 'r_value', 'min', 'days']);
    expect([whole('', F), whole('1.200', F), whole('100.000.001', F), whole('abc', F)]).toEqual([0, 1200, null, null]);
  });
  it('lập mới mà trùng mã thì giữ cả hai để máy chủ báo; sửa thì thay đúng chỗ', () => {
    const c: Content = { settings: { earn: true, tier_multiplier: false, redeem: false, min_redeem: 0, label: 'điểm' }, tiers: [], policies: [day, { ...day, code: 'DD2' }] }, moi = { ...day, title: 'Mới' };
    expect(withPolicy(c, moi, null).policies.map((p) => [p.code, p.title])).toEqual([['DD1', 'Đổi điểm'], ['DD2', 'Đổi điểm'], ['DD1', 'Mới']]);
    expect(withPolicy(c, moi, 'DD1').policies.map((p) => p.title)).toEqual(['Mới', 'Đổi điểm']);
  });
});

describe('L2-DIEM-MAN cài đặt và hạng', () => {
  const s = { earn: true, tier_multiplier: true, redeem: false, min_redeem: 1500, label: 'sao' }, tiers = [{ key: 'bac', name: 'Bạc', min_points: 1000, multiplier: '1.5' }], x = settingsForm({ settings: s, tiers, policies: [] }, F), dong = x.tiers[0]!;
  it('mở ra lưu lại không đổi gì; hạng xếp theo tổng điểm', () => {
    expect(settingsBody(x, F)).toEqual({ settings: s, tiers });
    expect(settingsBody({ ...x, tiers: [dong, { id: '2', key: ' Moi ', name: 'Mới', min_points: '', multiplier: '' }] }, F)).toMatchObject({ tiers: [{ key: 'moi', name: 'Mới', min_points: 0, multiplier: '1' }, { key: 'bac' }] });
  });
  it('ô hỏng thì không gửi', () => {
    expect([{ label: ' ' }, { min_redeem: '1,5' }, { tiers: [{ ...dong, key: 'Bạc' }] }, { tiers: [{ ...dong, name: '' }] }, { tiers: [{ ...dong, min_points: 'x' }] }, { tiers: [{ ...dong, multiplier: 'x' }] }].map((p) => settingsBody({ ...x, ...p }, F))).toEqual([{ bad: 'label' }, { bad: 'redeem' }, ...Array(4).fill({ bad: 'tier' })]);
  });
});

describe('L2-DIEM-MAN gửi và đọc lại', () => {
  it('sau khi lưu lấy bản đọc lại, không lấy câu trả lời phát lại đã bị che mã hạng', async () => {
    const goi: unknown[] = [], that = { version: 3, content: { tiers: [{ key: 'bac' }] } };
    const call: KeyedCall = async (id, input, o) => { goi.push([id, input, o?.key]); return id.endsWith('get') ? that : { version: 3, content: { tiers: [{ key: '***' }] } }; };
    const c: Content = { settings: { earn: true, tier_multiplier: false, redeem: false, min_redeem: 0, label: 'điểm' }, tiers: [], policies: [] };
    expect(await loyaltyApi(call).save(c, 2, 'K')).toBe(that);
    expect(goi).toEqual([['kiot.loyalty.program-save', { ...c, base_version: 2 }, 'K'], ['kiot.loyalty.program-get', {}, undefined]]);
  });
});
