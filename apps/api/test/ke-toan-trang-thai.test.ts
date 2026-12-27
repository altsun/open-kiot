// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — vector máy trạng thái giao: mọi hàng bảng trạng thái mục 6 của ACCOUNTING-PORT-v0; bảng mong đợi viết tay.
import { settleCancel } from '../src/ke-toan/huy.js';
import { describe, expect, it } from 'vitest';
import { DELIVERY_STATUSES, retryDelayMs, settle, shouldSplitBatch, type DeliveryOutcome, type DeliveryStatus } from '../src/ke-toan/trang-thai.js';

type Row = [string, DeliveryStatus, DeliveryOutcome, DeliveryStatus, 'send' | 'lookup' | 'none', string];
const res = (status: 'posted' | 'pending' | 'unchanged' | 'error', x = {}): DeliveryOutcome => ({ kind: 'result', status, ...x });
const look = (status: 'posted' | 'pending' | 'error' | 'cancelled' | 'missing', x = {}): DeliveryOutcome => ({ kind: 'lookup', status, ...x });
const http = (status: number, call: 'submit' | 'lookup' = 'submit'): DeliveryOutcome => ({ kind: 'http', status, call });
const net = (sent: boolean, call: 'submit' | 'lookup' = 'submit'): DeliveryOutcome => ({ kind: 'network', sent, call });

const TABLE: Row[] = [
  ['posted', 'sending', res('posted'), 'posted', 'none', ''],
  ['pending chờ duyệt', 'sending', res('pending'), 'pending', 'lookup', ''],
  ['pending + IN-BIZ-008', 'sending', res('pending', { code: 'IN-BIZ-008' }), 'pending', 'lookup', 'IN-BIZ-008'],
  ['pending + IN-BIZ-009', 'sending', res('pending', { code: 'IN-BIZ-009' }), 'pending', 'lookup', 'IN-BIZ-009'],
  ['tra: pending + SD-HOLD trong câu báo', 'pending', look('pending', { message: 'Ngày chưa đóng (SD-HOLD)' }), 'pending', 'lookup', 'SD-HOLD'],
  ['unchanged khi chưa biết', 'sending', res('unchanged'), 'unknown_timeout', 'lookup', 'UNCHANGED'],
  ['unchanged sau hết giờ', 'unknown_timeout', res('unchanged'), 'unknown_timeout', 'lookup', 'UNCHANGED'],
  ['unchanged khi đã posted', 'posted', res('unchanged'), 'posted', 'none', ''],
  ['unchanged khi đang pending', 'pending', res('unchanged'), 'pending', 'lookup', 'UNCHANGED'],
  ['error định khoản', 'sending', res('error', { code: 'POSTING_ERROR' }), 'accepted_error', 'lookup', 'POSTING_ERROR'],
  ['error cổng từ chối có intakeId', 'sending', res('error', { code: 'X', intakeId: '7' }), 'rejected_blocked', 'none', 'X'],
  ['error VALIDATION_ERROR', 'sending', res('error', { code: 'VALIDATION_ERROR' }), 'rejected_blocked', 'none', 'VALIDATION_ERROR'],
  ['error CONFLICT trong lô (IN-BIZ-005 / version thấp)', 'sending', res('error', { code: 'CONFLICT' }), 'rejected_blocked', 'none', 'CONFLICT'],
  ['HTTP 400', 'sending', http(400), 'rejected_blocked', 'none', 'HTTP_400'],
  ['HTTP 409', 'sending', http(409), 'rejected_blocked', 'none', 'HTTP_409'],
  ['HTTP 401', 'sending', http(401), 'queued', 'send', 'HTTP_401'],
  ['HTTP 403', 'sending', http(403), 'queued', 'send', 'HTTP_403'],
  ['HTTP 404 sai địa chỉ', 'sending', http(404), 'queued', 'send', 'HTTP_404'],
  ['HTTP 429', 'sending', http(429), 'rejected_retryable', 'send', 'HTTP_429'],
  ['HTTP 500', 'sending', http(500), 'rejected_retryable', 'send', 'HTTP_500'],
  ['HTTP 503', 'sending', http(503), 'rejected_retryable', 'send', 'HTTP_503'],
  ['mạng trước khi gửi', 'sending', net(false), 'rejected_retryable', 'send', 'NETWORK'],
  ['hết giờ sau khi gửi', 'sending', net(true), 'unknown_timeout', 'send', 'TIMEOUT'],
  ['tra: posted', 'unknown_timeout', look('posted'), 'posted', 'none', ''],
  ['tra: error', 'accepted_error', look('error', { code: 'E1' }), 'accepted_error', 'none', 'E1'],
  ['tra: cancelled', 'pending', look('cancelled'), 'cancelled', 'none', ''],
  ['tra: không có sau hết giờ ⇒ gửi lại', 'unknown_timeout', look('missing'), 'rejected_retryable', 'send', 'LEDGER_MISSING'],
  ['tra: không có dù đang pending ⇒ người kiểm', 'pending', look('missing'), 'pending', 'none', 'LEDGER_MISSING'],
  ['tra bị 403 (khoá thiếu documents:read) ⇒ giữ nguyên', 'pending', http(403, 'lookup'), 'pending', 'lookup', 'HTTP_403'],
  ['tra bị rớt mạng', 'unknown_timeout', net(true, 'lookup'), 'unknown_timeout', 'lookup', 'NETWORK'],
];

describe('bảng trạng thái mục 6', () => {
  for (const [name, from, o, status, next, code] of TABLE) it(name, () => expect(settle(from, o)).toMatchObject({ status, next, code }));
  it('chỉ sai cấu hình lúc gửi mới dừng cửa hàng', () => {
    const paused = TABLE.filter(([, from, o]) => settle(from, o).pauseShop).map(([n]) => n);
    expect(paused).toEqual(['HTTP 401', 'HTTP 403', 'HTTP 404 sai địa chỉ']);
  });
  it('chỉ 5xx / 429 / mạng tính vào ngắt mạch', () => {
    const failed = TABLE.filter(([, from, o]) => settle(from, o).shopFailure).map(([n]) => n);
    expect(failed).toEqual(['HTTP 429', 'HTTP 500', 'HTTP 503', 'mạng trước khi gửi', 'hết giờ sau khi gửi', 'tra bị rớt mạng']);
  });
});

describe('bất biến trên mọi cặp (trạng thái, kết quả)', () => {
  const outcomes = TABLE.map(([, , o]) => o);
  it('chỉ thành posted khi Kế toán nói posted, hoặc vốn đã posted', () => {
    for (const from of DELIVERY_STATUSES) for (const o of outcomes) {
      if (settle(from, o).status !== 'posted') continue;
      expect(from === 'posted' || ((o.kind === 'result' || o.kind === 'lookup') && o.status === 'posted'), `${from} + ${JSON.stringify(o)}`).toBe(true);
    }
  });
  it('không kết quả nào để lại sending, và posted / rejected_blocked không tự gửi lại', () => {
    for (const from of DELIVERY_STATUSES) for (const o of outcomes) {
      const s = settle(from, o);
      if (from !== 'sending') continue;
      expect(s.status).not.toBe('sending');
      if (s.status === 'posted' || s.status === 'rejected_blocked') expect(s.next).toBe('none');
    }
  });
});

describe('lùi giờ và chia lô', () => {
  it('2 / 4 / 8 / 15 phút, giữ 15, rải trong nửa sau', () => {
    const max = [1, 2, 3, 4, 5, 99].map((a) => retryDelayMs(a, 1) / 60_000), min = [1, 2, 3, 4].map((a) => retryDelayMs(a, 0) / 60_000);
    expect(max).toEqual([2, 4, 8, 15, 15, 15]);
    expect(min).toEqual([1, 2, 4, 7.5]);
  });
  it('4xx của cả lô có thể do một chứng từ ⇒ gửi lẻ; khoá sai / 5xx / lô một chứng từ thì không', () => {
    expect([400, 409, 413, 422].map((s) => shouldSplitBatch(s, 5))).toEqual([true, true, true, true]);
    expect([401, 403, 404, 429, 500, 503].map((s) => shouldSplitBatch(s, 5))).toEqual([false, false, false, false, false, false]);
    expect(shouldSplitBatch(400, 1)).toBe(false);
  });
});

describe('settleCancel — đơn bị huỷ sau khi đã gửi', () => {
  it.each([
    ['Kế toán huỷ luôn', 'posted', 0, { kind: 'cancel', status: 'cancelled' }, { status: 'cancelled', next: 'none' }],
    ['mới là đề xuất ⇒ chưa phải đã huỷ', 'posted', 0, { kind: 'cancel', status: 'requested' }, { status: 'pending', next: 'lookup', code: 'CANCEL_PENDING' }],
    ['tra thấy còn posted ⇒ báo huỷ lại', 'pending', 0, { kind: 'lookup', status: 'posted' }, { status: 'pending', next: 'cancel', backoff: true, code: 'CANCEL_NOT_APPLIED' }],
    ['tra thấy đã huỷ', 'pending', 0, { kind: 'lookup', status: 'cancelled' }, { status: 'cancelled', next: 'none' }],
    ['không có chứng từ lần đầu ⇒ chưa tin', 'unknown_timeout', 0, { kind: 'cancel', status: 'missing' }, { status: 'unknown_timeout', next: 'cancel', backoff: true }],
    ['không có chứng từ lần thứ ba', 'unknown_timeout', 2, { kind: 'cancel', status: 'missing' }, { status: 'cancelled', next: 'none', code: 'LEDGER_MISSING' }],
    ['thiếu quyền huỷ ⇒ chờ người, không dừng cửa hàng', 'posted', 0, { kind: 'http', status: 403, call: 'cancel', code: 'FORBIDDEN' }, { status: 'rejected_blocked', next: 'none', pauseShop: false, code: 'CANCEL_FORBIDDEN' }],
    ['khoá sai ⇒ dừng cửa hàng, giữ việc huỷ', 'posted', 0, { kind: 'http', status: 401, call: 'cancel' }, { status: 'posted', next: 'cancel', pauseShop: true }],
    ['mất trả lời ⇒ báo lại', 'pending', 0, { kind: 'network', sent: true, call: 'cancel' }, { status: 'pending', next: 'cancel', backoff: true, shopFailure: true }],
  ] as const)('%s', (_n, current, attempts, outcome, want) => { expect(settleCancel(current, attempts, outcome)).toMatchObject(want); });
});
