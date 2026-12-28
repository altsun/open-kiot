// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:41 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — phiếu khai đợt voucher và danh sách phát mã: chỉ đúng ô phải sửa, gửi đúng khuôn máy chủ.
import { describe, expect, it } from 'vitest';
import { campaignBody, campaignForm, emptyCampaign, issueBody, type Campaign, type CampaignForm } from '../src/model/voucher/admin';

const F = { locale: 'vi' }, ok: CampaignForm = { ...emptyCampaign('2026-12-28'), code: 'TET', name: 'Tết', discount_value: '50.000' };
const body = (p: Partial<CampaignForm> = {}) => campaignBody({ ...ok, ...p }, F), bad = (p: Partial<CampaignForm>) => { const r = body(p); return 'bad' in r ? r.bad : 'được'; };

describe('L2-VOUCHER-MAN phiếu khai đợt', () => {
  it('ô để trống thành mặc định của máy chủ; tiền gõ kiểu Việt đọc đúng', () => {
    expect(body({ min_order: '200.000', branches: 'cn1, CN2  cn1' })).toEqual({ body: { code: 'TET', name: 'Tết', kind: 'cash', issuer: 'shop', brand_partner: '', payment_method: '', discount_type: 'amount', discount_value: '50000', max_discount: '0', item_ids: [], branches: ['CN1', 'CN2'], min_order: '200000',
      per_customer: 0, valid_from: '2026-12-28', valid_to: null, valid_days: 0, auto_rule: null, note: '', status: 'active' } });
    expect((body({ kind: 'cash', item_ids: ['X'], discount_type: 'amount', max_discount: '10.000' }) as { body: object }).body).toMatchObject({ item_ids: [], max_discount: '0' });
  });
  it('chỉ đúng ô đầu tiên phải sửa', () => {
    expect([bad({ code: 'Tết' }), bad({ name: ' ' }), bad({ discount_value: '0' }), bad({ discount_type: 'percent', discount_value: '101' }), bad({ discount_type: 'percent', discount_value: '100' }), bad({ kind: 'next_purchase' }), bad({ issuer: 'brand' }), bad({ issuer: 'brand', brand_partner: 'Hãng' }),
      bad({ min_order: 'x' }), bad({ per_customer: '1001' }), bad({ valid_from: '' }), bad({ valid_to: '2026-12-27' }), bad({ valid_days: '1,5' }), bad({ auto: true }), bad({ auto: true, auto_items: ['A'], auto_qty: '0' })])
      .toEqual(['code', 'name', 'value', 'value', 'được', 'items', 'partner', 'method', 'min', 'per', 'from', 'to', 'days', 'auto_items', 'auto_qty']);
  });
  it('mở đợt cũ rồi lưu lại không đổi gì, kể cả cửa hàng tự phát mà màn này không cho sửa', () => {
    const c: Campaign = { id: '7', code: 'SUA', name: 'Sữa', kind: 'next_purchase', issuer: 'brand', brand_partner: 'Hãng A', payment_method: 'VCA', discount_type: 'percent', discount_value: '10', max_discount: '30000', item_ids: ['A'], branches: ['CN1'], min_order: '0', per_customer: 2,
      valid_from: '2026-12-01', valid_to: '2026-12-31', valid_days: 30, auto_rule: { items: ['B'], min_qty: '2', branches: ['CN3'] }, note: 'x', status: 'active', stats: { issued: 1, active: 1, used: 0, expired: 0, revoked: 0, amount: '0' } };
    const { id: _i, stats: _s, ...goc } = c;
    expect(campaignBody(campaignForm(c), F, c.auto_rule)).toEqual({ body: goc });
  });
});

describe('L2-VOUCHER-MAN phát mã', () => {
  const x = { mode: 'generate' as const, phones: '', per: '1', prefix: '', qty: '', rows: '' };
  it('theo số điện thoại: bỏ số trùng, nhân số mã mỗi khách, không quá 5.000', () => {
    expect(issueBody({ ...x, phones: '0900000001\n0900000002, 0900000001', per: '2', prefix: 'TET' })).toEqual({ n: 4, body: { mode: 'generate', phones: ['0900000001', '0900000002'], per_phone: 2, prefix: 'TET' } });
    expect([issueBody(x), issueBody({ ...x, phones: '1', per: '21' }), issueBody({ ...x, phones: '1', prefix: 'T T' }), issueBody({ ...x, phones: Array.from({ length: 251 }, (_, i) => i).join('\n'), per: '20' })]).toEqual([{ bad: 'phones' }, { bad: 'per' }, { bad: 'prefix' }, { bad: 'phones' }]);
  });
  it('theo lô và nạp mã đã in: giữ nguyên từng dòng để máy chủ báo dòng hỏng', () => {
    expect([issueBody({ ...x, mode: 'batch', qty: '5000' }), issueBody({ ...x, mode: 'batch', qty: '5001' }), issueBody({ ...x, mode: 'batch' })]).toEqual([{ n: 5000, body: { mode: 'batch', qty: 5000, prefix: '' } }, { bad: 'qty' }, { bad: 'qty' }]);
    expect(issueBody({ ...x, mode: 'import', rows: 'A1, 0900000001\n\nA2\tsai\nA2' })).toEqual({ n: 3, body: { mode: 'import', rows: [{ code: 'A1', phone: '0900000001' }, { code: 'A2', phone: 'sai' }, { code: 'A2', phone: '' }] } });
    expect(issueBody({ ...x, mode: 'import' })).toEqual({ bad: 'rows' });
  });
});
