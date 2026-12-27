// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:59 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — khi nào tự mở hộp hoá đơn sau thanh toán, khi nào có nút Hoá đơn VAT, khi nào mở lại để sửa người mua.
import { describe, expect, it } from 'vitest';
import type { EinvoiceState, Issuer } from '../src/model/einvoice/api';
import { hasVatButton, opensAfterPay, reopens } from '../src/model/einvoice/after-pay';

const x = (issuer: Issuer, state: EinvoiceState = 'none', can_issue = true) => ({ issuer, state, can_issue });
describe('L1-HOA-DON sau thanh toán', () => {
  it('tự mở khi cửa hàng có hoá đơn điện tử và đơn chưa qua hộp này; chưa bật, đơn còn chờ tiền hoặc đã xử lý thì không', () => {
    expect([x('kiot'), x('accounting')].map(opensAfterPay)).toEqual([true, true]);
    expect([x('none'), x('kiot', 'none', false), x('kiot', 'queued'), x('kiot', 'skipped'), x('accounting', 'accounting')].map(opensAfterPay)).toEqual([false, false, false, false, false]);
  });
  it('đơn chờ Kế toán phát hành thì màn kết quả không có nút Hoá đơn VAT', () => {
    expect((['kiot', 'accounting', 'none'] as const).map((issuer) => hasVatButton({ issuer }))).toEqual([true, false, false]);
  });
  it('chỉ mở lại khi người mua sai; lỗi khác để thu ngân tự bấm', () => {
    const e = (state: EinvoiceState, code: string, issuer: Issuer = 'kiot') => reopens({ issuer, state, code, message: '' });
    expect([e('issue_error', 'BUYER_TAX_CODE'), e('issue_error', 'TIMEOUT'), e('done', ''), e('issue_error', 'BUYER_TAX_CODE', 'none')]).toEqual([true, false, false, false]);
  });
});
