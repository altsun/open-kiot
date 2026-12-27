// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:36 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-STT — hộp hoá đơn ngay sau thu tiền luôn có lối ra, và chỉ lỗi người mua mới giữ lại để sửa.
import { describe, expect, it } from 'vitest';
import { boxExits, isBuyerProblem, type BoxState } from '../src/model/einvoice/after-pay-box';

const mo = { can_issue: true }, at = (s: Partial<BoxState>) => boxExits({ x: mo, error: null, busy: false, slow: false, ...s });
const nem = (code: string, details?: Record<string, unknown>) => Object.assign(new Error('x'), { code, ...(details ? { details } : {}) });

describe('P5-HDDT-STT lối ra của hộp', () => {
  it('chờ trong hộp khi máy chủ chưa trả lời; quá hạn chờ thì in bill và đóng được, dù đang đọc hay đang gửi', () => {
    expect([at({ x: null, busy: true }), at({ busy: true }), at({ x: null, busy: true, slow: true }), at({ busy: true, slow: true })]).toEqual([['wait'], ['wait'], ['fail'], ['fail']]);
  });
  it('đọc được thì chỉ có Gửi thuế; không còn gì để hỏi thì in bill và đóng', () => {
    expect([at({}), at({ x: { can_issue: false } })]).toEqual([['send'], ['print']]);
  });
  it('mất mạng, hết giờ, lỗi máy chủ, hết phiên, thiếu quyền, lỗi lạ: đều là lỗi kỹ thuật, có lối ra', () => {
    for (const e of [new TypeError('fetch failed'), new DOMException('x', 'TimeoutError'), nem('INTERNAL_ERROR'), nem('UNAUTHORIZED'), nem('FORBIDDEN'), nem('RATE_LIMITED'), nem('CONFLICT', { code: 'NO_PROVIDER' }), nem('VALIDATION_ERROR'), 'chuoi', {}]) {
      expect(at({ error: e })).toEqual(['send', 'fail']);
      expect(at({ x: null, error: e })).toEqual(['fail']);
    }
  });
  it('người mua sai thì ở lại sửa; lần trước đã tới máy chủ mà mất trả lời thì coi như đã gửi', () => {
    const e = nem('VALIDATION_ERROR', { code: 'BUYER_INVALID', field: 'address' });
    expect([isBuyerProblem(e), at({ error: e }), at({ error: nem('CONFLICT', { code: 'EINVOICE_BUSY' }) }), at({ error: nem('CONFLICT', { code: 'EINVOICE_ISSUED' }) })]).toEqual([true, ['send'], ['print'], ['print']]);
  });
  it('đơn có hàng dưới 24 tháng: máy chủ đòi xác nhận thì ở lại hộp để bấm lần nữa, không coi là lỗi kỹ thuật', () => {
    expect(at({ error: nem('CONFLICT', { code: 'UNDER24_CONFIRM' }) })).toEqual(['send']);
  });
});
