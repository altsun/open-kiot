// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:21 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — ghép đề nghị với phiếu, bước của luồng, việc cần xử lý, bước được làm, số thực nhận, tệp bảng tính.
import { describe, expect, it } from 'vitest';
import { badDays, buildFlow, cannotShip, countReceipt, filterFlow, nearDays, needsAction, sideOf, stageCounts, stepsOf } from '../src/model/stock/flow';
import type { RequestRow, Ticket, TicketRow } from '../src/model/stock/transfer-api';
import { stockMoveHash, stockMoveOf } from '../src/model/route';
import { sheet } from '../src/view/sheet';

const tk = (n: string, x: Partial<TicketRow> = {}): TicketRow => ({ transfer_ref: `kiot.transfer:${n}`, transfer_no: `CK-${n}`, doc_date: '2026-12-26', from_branch: 'A', from_kho: 'KA', to_branch: 'B', to_kho: 'KB', status: 'shipped', note: '', line_count: 2, total_qty: '12', direction: 'in', status_label: 'Chờ nhận', tone: 'warning', can_receive: true, can_reject: true, ...x });
const rq = (n: string, x: Partial<RequestRow> = {}): RequestRow => ({ request_ref: `kiot.transfer-request:${n}`, request_no: `DN-${n}`, doc_date: '2026-12-25', from_branch: 'A', to_branch: 'B', to_kho: 'KB', status: 'pending', status_label: 'Chờ duyệt', note: '', line_count: 1, total_qty: '9', created_by_name: 'Lan', transfer_ref: null, transfer_no: null, editable: true, can_decide: true, ...x });

describe('L1-CHUYEN-KHO luồng', () => {
  const flows = buildFlow({
    tickets: [tk('1'), tk('2', { status: 'received', can_receive: false, status_label: 'Đã nhận', doc_date: '2026-12-27' }), tk('3', { status: 'draft', can_receive: false }), tk('4', { status: 'cancelled', can_receive: false }), tk('5', { direction: 'out', can_receive: false, status: 'receiving' })],
    requests: [rq('1', { status: 'converted', transfer_ref: 'kiot.transfer:1', transfer_no: 'CK-1', can_decide: false }), rq('2'), rq('3', { status: 'converted', transfer_ref: 'kiot.transfer:9', transfer_no: 'CK-9', status_label: 'Đã lập phiếu', can_decide: false }), rq('4', { status: 'rejected', can_decide: false })],
  });
  const by = (no: string) => flows.find((f) => f.requestNo === no || (!f.requestNo && f.transferNo === no))!;
  it('đề nghị có phiếu trong danh sách thì thành một dòng, lấy số và trạng thái của phiếu; phiếu lập thẳng là dòng riêng; mới nhất trước', () => {
    expect(flows).toHaveLength(8);
    expect(by('DN-1')).toMatchObject({ transferNo: 'CK-1', qty: '12', lines: 2, label: 'Chờ nhận', stage: 'cho-nhan', from: 'A', to: 'B (KB)' });
    expect(by('DN-3')).toMatchObject({ ticket: null, transferNo: 'CK-9', transferRef: 'kiot.transfer:9', label: 'Đã lập phiếu', stage: 'dang-chuyen' });
    expect(by('CK-2')).toMatchObject({ requestNo: '', from: 'A (KA)' });
    expect(flows[0]!.transferNo).toBe('CK-2');
  });
  it('đếm theo bước; lọc theo bước và chữ tìm', () => {
    expect(stageCounts(flows)).toEqual({ all: 8, 'cho-duyet': 2, 'dang-chuyen': 2, 'cho-nhan': 1, xong: 1, huy: 2 });
    expect(filterFlow(flows, 'huy', '').map((f) => f.requestNo || f.transferNo).sort()).toEqual(['CK-4', 'DN-4']);
    expect(filterFlow(flows, 'all', ' ck-9 ').map((f) => f.requestNo)).toEqual(['DN-3']);
    expect(filterFlow(flows, 'xong', 'dn')).toEqual([]);
  });
  it('cần xử lý: chỉ phiếu về đang chờ nhận và đề nghị chờ mình duyệt', () => {
    expect(flows.filter(needsAction).map((f) => f.requestNo).sort()).toEqual(['DN-1', 'DN-2']);
  });
  it('khoảng ngày mặc định ba ngày hai phía; từ ngày sau đến ngày là sai, để trống thì được', () => {
    expect(nearDays('2026-12-30')).toEqual({ from: '2026-12-27', to: '2027-01-02' });
    expect([badDays({ from: '2026-12-02', to: '2026-12-01' }), badDays({ from: '2026-12-02', to: '' }), badDays({ from: '', to: '' })]).toEqual([true, false, false]);
  });
});

describe('L1-CHUYEN-KHO phiếu', () => {
  const p = { from_branch: 'A', to_branch: 'B', status: 'shipped' as const }, all = ['kiot:chuyen-kho-nhan', 'kiot:chuyen-kho-duyet', 'kiot:chuyen-kho-huy', 'kiot:chuyen-kho-lap'];
  it('bước theo phía, trạng thái và quyền', () => {
    expect([sideOf(p, 'B'), sideOf(p, 'A'), sideOf({ from_branch: 'A', to_branch: 'A', status: 'received' }, 'A')]).toEqual(['in', 'out', 'out']);
    expect([stepsOf(p, 'B', all), stepsOf(p, 'A', all), stepsOf({ ...p, status: 'draft' }, 'A', all), stepsOf({ ...p, status: 'received' }, 'B', all), stepsOf({ ...p, status: 'cancelled' }, 'A', all)])
      .toEqual([['receive', 'reject', 'note'], ['unship', 'cancel', 'note'], ['ship', 'cancel', 'note'], ['unreceive', 'note'], []]);
    expect([stepsOf({ ...p, status: 'rejected' }, 'B', all), stepsOf({ ...p, status: 'rejected' }, 'A', all), stepsOf({ ...p, status: 'rejected' }, 'B', ['kiot:chuyen-kho-nhan'])]).toEqual([['restore'], [], []]); // L4-CHUYEN-LAI
    expect(stepsOf(p, 'B', ['kiot:chuyen-kho-xem'])).toEqual([]);
    expect(cannotShip({ created_by: 'user:1', edited_by: 'user:1' }, 'user:1')).toContain('người lập phiếu này');
    expect(cannotShip({ created_by: 'user:1', edited_by: 'user:1' }, 'user:2')).toBeNull();
  });
  const line = (k: string, pending: string) => ({ line_key: k, sku: k, pending }) as Ticket['lines'][number], doc = { lines: [line('a', '10'), line('b', '4.5'), line('c', '0')] };
  it('nhận đủ thì không gửi dòng nào; nhận thiếu thì chỉ gửi dòng khác và liệt kê phần thiếu', () => {
    expect(countReceipt(doc, { a: '10', b: '4.5', c: '0' })).toMatchObject({ ready: true, lines: [], short: [], issue: null });
    expect(countReceipt(doc, { a: '8', b: '4.5', c: '0' })).toMatchObject({ ready: true, lines: [{ line_key: 'a', qty: '8' }], short: [{ sku: 'a', got: '8', want: '10' }] });
    expect(countReceipt(doc, { a: '0', b: '4.5', c: '0' })).toMatchObject({ ready: true, lines: [{ line_key: 'a', qty: '0' }] });
  });
  it('trống, vượt số chờ, hoặc mọi dòng bằng 0 thì chưa nhận được', () => {
    expect([countReceipt(doc, { a: null, b: '4.5' }), countReceipt(doc, { a: '10.5', b: '4.5' }), countReceipt(doc, { a: '0', b: '0' })].map((c) => [c.ready, c.issue])).toEqual([[false, 'blank'], [false, 'over'], [false, 'nothing']]);
    expect([...countReceipt(doc, { a: '11', b: '4.5' }).bad]).toEqual(['a']);
  });
});

it('L1-CHUYEN-KHO tệp bảng tính: chữ người dùng gõ không thành thẻ HTML, ô nào cũng khai kiểu văn bản', () => {
  const x = sheet('chuyen-kho', 'Tên', ['A'], [['=1+1'], ['<img src=x>']]);
  expect(x.filename).toMatch(/^chuyen-kho-\d{8}-\d{4}\.xls$/);
  expect(x.content).not.toContain('<img');
  expect(x.content.match(/mso-number-format:'\\@'/g)).toHaveLength(2);
});

it('L1-CHUYEN-KHO địa chỉ của một lần chuyển giữ cả đề nghị lẫn phiếu', () => {
  expect(stockMoveOf(stockMoveHash('kiot.transfer-request:1', 'kiot.transfer:2'))).toEqual({ request: 'kiot.transfer-request:1', ticket: 'kiot.transfer:2' });
  expect([stockMoveOf(stockMoveHash(null, 'kiot.transfer:2')), stockMoveOf('#/chuyen-kho')]).toEqual([{ request: null, ticket: 'kiot.transfer:2' }, null]);
});
