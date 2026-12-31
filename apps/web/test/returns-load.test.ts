// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 08:23 PM Johnny Chu - Chu Hoàng Anh] HOAN-TIM-DON — mở hộp hoàn hàng tốn đúng hai yêu cầu dù cửa hàng có bao nhiêu quầy; đơn của quầy không thuộc người này vẫn mở được, chỉ không hiện khách và tổng đơn.
import { expect, it } from 'vitest';
import type { KeyedCall } from '../src/model/http';
import { returnsApi } from '../src/model/returns/api';

const ID = 'kiot.sale:01A', PREPARED = { sale_id: ID, sale_no: 'HD-1', sale_status: 'confirmed', deadline: '2027-01-03', late: false, blocks: [], bad_kho: '', requests: [], lines: [] };
const make = (detail: () => Promise<unknown>) => {
  const sent: [string, unknown][] = [];
  const call = ((id: string, input: unknown) => { sent.push([id, input]); return id === 'kiot.return.prepare' ? Promise.resolve(PREPARED) : detail(); }) as unknown as KeyedCall;
  return { sent, api: returnsApi(call) };
};

it('đọc thẳng đơn theo mã máy chủ trả, không hỏi danh sách đơn của quầy nào', async () => {
  const { sent, api } = make(() => Promise.resolve({ sale_id: ID, sale_no: 'HD-1' }));
  expect((await api.load('HD-1', 'Q1')).order).toEqual({ sale_id: ID, sale_no: 'HD-1' });
  expect(sent).toEqual([['kiot.return.prepare', { sale_no: 'HD-1', quay: 'Q1' }], ['kiot.sale.get', { sale_id: ID }]]);
});

it('đơn của quầy không thuộc người này ⇒ vẫn mở, không có phần khách; lỗi khác thì báo ra', async () => {
  expect(await make(() => Promise.reject({ status: 403, code: 'FORBIDDEN' })).api.load('HD-1', 'Q1')).toMatchObject({ saleNo: 'HD-1', order: null });
  await expect(make(() => Promise.reject({ status: 500, code: 'INTERNAL_ERROR' })).api.load('HD-1', 'Q1')).rejects.toMatchObject({ status: 500 });
});
