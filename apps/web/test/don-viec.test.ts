// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:26 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — dấu đã in chỉ ghi khi in được; ghi dấu hỏng không làm hỏng việc in; lọc đã in gửi máy chủ ở mọi trang.
import { describe, expect, it } from 'vitest';
import { printJobs } from '../src/controller/print/print-jobs';
import type { KeyedCall } from '../src/model/http';
import { ordersApi } from '../src/model/orders/api';

describe('L2-DON-VIEC dấu đã in', () => {
  it('in hỏng thì chưa có dấu, in lại được mới có; mỗi lần in một dấu', async () => {
    let hong = true, dau = 0;
    const jobs = printJobs(() => { if (hong) throw new Error('máy in'); }), viec = { id: 'A', no: 'A', make: async () => [], done: () => { dau++; } };
    await jobs.run(viec); expect([dau, jobs.failed().length]).toEqual([0, 1]);
    hong = false;
    await jobs.run(jobs.failed()[0]!); expect([dau, jobs.failed().length]).toEqual([1, 0]);
    await jobs.run(viec); expect(dau).toBe(2);
  });
  it('máy chủ không nhận dấu thì thôi, không ném lỗi', async () => {
    const call = (() => Promise.reject(new Error('mất mạng'))) as unknown as KeyedCall;
    await expect(ordersApi(call).printed('s', 'k')).resolves.toBeUndefined();
  });
  it('lọc đã in gửi kèm ở mọi trang; không lọc thì không gửi', async () => {
    const seen: unknown[] = [];
    const call = (async (_a: string, i: { printed?: string; cursor?: string }) => { seen.push(i.printed); return { items: [], next_cursor: i.cursor ? null : '1', total: 0 }; }) as unknown as KeyedCall;
    await ordersApi(call).list('Q', 'a', 'b', '', () => false, '', 'no'); await ordersApi(call).list('Q', 'a', 'b');
    expect(seen).toEqual(['no', 'no', undefined, undefined]);
  });
});
