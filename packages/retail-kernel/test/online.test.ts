// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — luật vòng đời đơn online.
import { describe, expect, it } from 'vitest';
import { onlineAcceptedCancel, onlineBotActions, onlineCancelKinds, onlineCode, onlineEditable, onlineMayGo, onlineOpen, onlineSaleSource, onlineStep, type OnlineStatus } from '../src/index.js';

const ALL: OnlineStatus[] = ['new', 'confirmed', 'shipping', 'done', 'cancelled'];
describe('L2-ONLINE luật đơn online', () => {
  it('bước đi tới: đơn mới được đi tắt, không lùi, đơn đã đóng đứng yên', () => {
    expect(ALL.map((s) => [onlineMayGo(s, 'confirmed'), onlineMayGo(s, 'shipping')])).toEqual([[true, true], [false, true], [false, false], [false, false], [false, false]]);
    expect([ALL.filter(onlineOpen), ALL.filter(onlineEditable)]).toEqual([['new', 'confirmed', 'shipping'], ['new', 'confirmed']]);
  });
  it('loại huỷ: chưa xác nhận thì chưa có bom, đang giao thì không còn là khách huỷ', () => {
    expect(ALL.map(onlineCancelKinds)).toEqual([['customer', 'shop'], ['customer', 'bom', 'shop'], ['bom', 'shop'], [], []]);
    expect(ALL.slice(0, 3).map(onlineAcceptedCancel)).toEqual(['customer', 'customer', 'bom']);
  });
  it('việc của bot theo bước: khiếu nại chỉ khi hàng đã đi, đơn đóng thì chỉ nhắn', () => {
    expect(ALL.map((s) => onlineBotActions(s).join())).toEqual(['update,cancel,payment,messages,note', 'update,cancel,payment,messages,note', 'update,cancel,payment,complaint,messages,note', 'complaint,messages,note', 'messages,note']);
  });
  it('mỗi bước một nút chính; khách đến lấy thì khỏi qua Đang giao', () => {
    const step = (status: OnlineStatus, address: string) => { const s = onlineStep({ status, address }); return [s.index, s.primary, s.alt]; };
    expect(ALL.map((s) => step(s, '12 Lê Lợi'))).toEqual([[0, 'confirm', null], [1, 'ship', 'complete'], [2, 'complete', null], [3, null, null], [-1, null, null]]);
    expect(step('confirmed', '  ')).toEqual([1, 'complete', null]);
  });
  it('mã đơn: ngày và số thứ tự ít nhất bốn chữ số', () => {
    expect([onlineCode('2026-12-07', 3), onlineCode('2026-12-07', 12345)]).toEqual(['OL2612070003', 'OL26120712345']);
  });
  it('kênh của hoá đơn: trùng mã, trùng tên, gần đúng, kênh online đầu tiên; đơn lập tay giữ mặc định', () => {
    const list = [{ code: 'GAN', name: 'Gần shop', kind: 'offline' }, { code: 'WEBSITE', name: 'Website', kind: 'online' }, { code: 'FACEBOOK_AD', name: 'Quảng cáo', kind: 'online' }, { code: 'K9', name: 'Zalo', kind: 'online' }];
    expect(['gan', 'zalo', 'FB', 'ZL', 'LA', 'tay', '', 'TAY'].map((s) => onlineSaleSource(s, list))).toEqual(['GAN', 'K9', 'FACEBOOK_AD', 'K9', 'WEBSITE', undefined, undefined, undefined]);
    expect(onlineSaleSource('FB', list.slice(0, 1))).toBeUndefined();
  });
});
