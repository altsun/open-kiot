// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] P3-2 — ý định trả tiền: một khoá + một nội dung cho tới khi máy chủ trả lời dứt khoát; khoá đi nguyên qua lớp làm mới vé.
import { describe, expect, it } from 'vitest';
import type { ActionRoutes } from '@bizcity/web-shell/action-client';
import { KEY_SAFE_MS, classify, errorCode, isExpired, markSent, newAttempt, recordedSale } from '../src/model/sale/attempt';
import { httpCall, newId } from '../src/model/http';
import { createSessionCall } from '../src/model/session';

const line = { key: 'd1', itemId: 'sua', sku: 'SUA', name: 'Sữa', unit: 'Hộp', units: [], qty: '2', available: '10' };
const tab = { id: 't', no: 1, lines: [line], touchedAt: 0 };
const make = (now = 0) => newAttempt('Q1', tab, [{ method: 'TM', amount: '14000', tendered: '20000' }], '14000', { now, id: () => 'khoa-1' });

describe('P3-2 ý định trả tiền', () => {
  it('chốt khoá và nội dung lúc bấm; đếm lần gửi không đổi hai thứ đó', () => {
    const a = make();
    expect(a.body).toEqual({ quay: 'Q1', lines: [{ line_key: 'd1', item_id: 'sua', unit: 'Hộp', qty: '2' }], payments: [{ method: 'TM', amount: '14000', tendered: '20000' }], expected_total: '14000' });
    const b = markSent(markSent(a));
    expect([b.key, b.body, b.sends]).toEqual(['khoa-1', a.body, 2]);
  });

  it('máy chủ từ chối dứt khoát ở lần đầu ⇒ mở giỏ', () => {
    expect(classify({ status: 409, code: 'CONFLICT', details: { code: 'STOCK_INSUFFICIENT' } }, 1)).toBe('rejected');
    expect(classify({ status: 403, code: 'FORBIDDEN' }, 1)).toBe('rejected');
  });

  it('không biết kết quả ⇒ giữ khoá', () => {
    for (const e of [new TypeError('Failed to fetch'), { status: 0, code: 'NETWORK_ERROR' }, { status: 500, code: 'INTERNAL_ERROR' }, { status: 502 }, { status: 408, code: 'X' }, { status: 429, code: 'RATE_LIMITED' },
      { status: 409, code: 'IDEMPOTENCY_CONFLICT' }, { status: 400 }, undefined]) expect(classify(e, 1), JSON.stringify(e)).toBe('uncertain');
  });

  it('gửi lại mà bị chặn TRƯỚC lớp chống trùng (vé, quyền, khuôn) thì lần trước vẫn có thể đã tạo đơn ⇒ giữ khoá', () => {
    expect(classify({ status: 401, code: 'UNAUTHORIZED' }, 2)).toBe('uncertain');
    expect(classify({ status: 403, code: 'FORBIDDEN', details: { permission: 'kiot:ban-hang-lap' } }, 2)).toBe('uncertain');
    expect(classify({ status: 400, code: 'VALIDATION_ERROR' }, 2)).toBe('uncertain');
    expect(classify({ status: 409, code: 'CONFLICT', details: { code: 'PRICE_CHANGED' } }, 2)).toBe('rejected');
  });

  // [2026-12-28 10:35 PM Johnny Chu - Chu Hoàng Anh] L1-DON-DA-GHI — hợp đồng BAN-MAT-MANG-v1 mục 2
  it('máy chủ báo khoá này đã có đơn ⇒ không phải từ chối, dù là lần gửi đầu; nêu mã đơn thì mở đúng đơn đó', () => {
    const e = { status: 409, code: 'CONFLICT', message: 'Đơn này đã ghi', details: { code: 'SALE_ALREADY_RECORDED', sale_id: 'kiot.sale:01A', sale_no: 'HD-1' } };
    expect([classify(e, 1), classify(e, 2), recordedSale(e)]).toEqual(['uncertain', 'uncertain', 'kiot.sale:01A']);
    const thieu = { ...e, details: { code: 'SALE_ALREADY_RECORDED' } };
    expect([classify(thieu, 1), recordedSale(thieu)]).toEqual(['uncertain', null]);
    expect([recordedSale({ status: 409, code: 'CONFLICT', details: { code: 'STOCK_INSUFFICIENT', sale_id: 'kiot.sale:01A' } }), recordedSale(undefined)]).toEqual([null, null]);
  });

  it('quá hạn giữ khoá của máy chủ ⇒ không gửi lại', () => {
    expect(isExpired(make(), KEY_SAFE_MS - 1)).toBe(false);
    expect(isExpired(make(), KEY_SAFE_MS)).toBe(true);
    expect(KEY_SAFE_MS).toBeLessThan(7 * 24 * 3600_000);
  });

  it('mã lỗi: details.code, rồi mã trong ngoặc cuối câu, rồi mã phong bì', () => {
    expect(errorCode({ code: 'CONFLICT', details: { code: 'PRICE_CHANGED' } })).toBe('PRICE_CHANGED');
    expect(errorCode({ code: 'FORBIDDEN', message: 'Không đứng quầy này (QUAY_NOT_ASSIGNED)' })).toBe('QUAY_NOT_ASSIGNED');
    expect(errorCode({ code: 'FORBIDDEN', message: 'Thiếu quyền' })).toBe('FORBIDDEN');
    expect(errorCode(new TypeError('x'))).toBe('NETWORK_ERROR');
    const hetGio = new DOMException('The operation timed out.', 'TimeoutError');
    expect(hetGio.code).toBe(23);
    expect(errorCode(hetGio)).toBe('NETWORK_ERROR');
  });
});

describe('P3-2 khoá trên đường truyền', () => {
  const routes = { 'kiot.sale.confirm': { method: 'POST', path: '/api/v1/kiot/ban-hang' } } as unknown as ActionRoutes;
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('vé hết hạn giữa chừng: lần gọi lại dùng đúng khoá và nội dung cũ', async () => {
    const sent: { key: string | null; auth: string | null; body: string }[] = [];
    const f = (async (_u: string, i: RequestInit) => {
      const h = new Headers(i.headers);
      sent.push({ key: h.get('idempotency-key'), auth: h.get('authorization'), body: String(i.body) });
      return h.get('authorization') === 'Bearer cu' ? reply(401, { error: { code: 'UNAUTHORIZED', message: 'hết hạn' } }) : reply(201, { data: { sale_no: 'S1' } });
    }) as unknown as typeof fetch;
    let token = 'cu';
    const call = createSessionCall({
      makeCall: (t) => httpCall(routes, () => ({ authorization: `Bearer ${t}` }), f), getToken: () => token,
      refresh: async () => ({ accessToken: 'moi', user: { id: '1', email: 'a@vi-du.test' }, mustChangePassword: false }) as never,
      onToken: (r) => { token = r.accessToken; }, onExpired: () => {},
    });
    expect(await call('kiot.sale.confirm', { quay: 'Q1' }, { key: 'khoa-1' })).toEqual({ sale_no: 'S1' });
    expect(sent.map((x) => [x.key, x.auth])).toEqual([['khoa-1', 'Bearer cu'], ['khoa-1', 'Bearer moi']]);
    expect(sent[0]!.body).toBe(sent[1]!.body);
  });

  it('không đưa khoá ⇒ mỗi lần gọi một khoá riêng', async () => {
    const keys: (string | null)[] = [];
    const f = (async (_u: string, i: RequestInit) => { keys.push(new Headers(i.headers).get('idempotency-key')); return reply(200, { data: {} }); }) as unknown as typeof fetch;
    const call = httpCall(routes, () => ({}), f);
    await call('kiot.sale.confirm', {}); await call('kiot.sale.confirm', {});
    expect(new Set(keys).size).toBe(2);
    expect(newId()).toMatch(/^[0-9a-f]{32}$/);
  });
});
