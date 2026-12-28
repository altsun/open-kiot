// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:57 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — lịch sử hoàn hàng: bảng Excel, câu lỗi theo mã, các lý do bị chặn, phiếu theo bước duyệt.
import { describe, expect, it } from 'vitest';
import { returnsEn } from '../src/i18n/returns-en';
import { returnsVi } from '../src/i18n/returns-vi';
import { ordersVi } from '../src/i18n/orders-vi';
import { saleVi } from '../src/i18n/sale-vi';
import { returnApprovalVi } from '../src/i18n/return-approval-vi';
import { gateOf, type Block, type ReturnRequest } from '../src/model/return-approval/api';
import type { ReturnRow } from '../src/model/returns/api';
import { returnError, returnLoadError } from '../src/model/returns/errors';
import { goodsText, reasonText, returnsSheet } from '../src/model/returns/list';

const words: Record<string, string> = { ...saleVi, ...ordersVi, ...returnsVi, ...returnApprovalVi };
const t = ((k: string, p: Record<string, unknown> = {}) => (words[k] ?? k).replace(/\{(\w+)\}/g, (_a, x: string) => String(p[x] ?? ''))) as never;
const f = { locale: 'vi' } as const;
const row = (x: Partial<ReturnRow> = {}): ReturnRow => ({ return_no: 'TH-1', sale_id: 'kiot.sale:1', sale_no: 'HD-1', quay: 'Q1', created_at: '2026-12-27T03:05:00.000Z', created_by_name: 'Lan', partner_name: 'Chị Hoa', partner_phone: '0900000001', total: '33333', refund_method: 'TM', reason: 'rách', late: false,
  items: '1.5', points_short: '', goods: [{ name: 'Khăn', unit: 'Gói', qty: '1.5', condition: 'good' }], ...x });
const err = (code: string, details: object = {}) => ({ status: 409, code: 'CONFLICT', message: 'câu máy chủ', details: { code, ...details } });

describe('L3-TRA-QL bảng Excel phiếu hoàn', () => {
  it('tên tệp theo khoảng ngày; đủ cột, hàng hoàn, tiền và số món là ô số; dòng cuối cộng đúng, số lẻ không lệch', () => {
    const file = returnsSheet([row(), row({ return_no: 'TH-2', partner_name: '', partner_phone: '', total: '66667', items: '0.1', refund_method: 'DOI_TRU', goods: [{ name: 'Tã', unit: 'Gói', qty: '0.1', condition: 'bad' }] })], { from: '2026-12-01', to: '2026-12-27' }, t, f, new Date(2026, 11, 27, 9, 5));
    expect(file.filename).toBe('hoan-hang-2026-12-01-2026-12-27-202612270905.xls');
    const rows = [...file.content.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((c) => (c[1]!.includes('x:num') ? Number(c[2]) : c[2])));
    expect(rows[0]).toEqual(['STT', 'Mã hoàn', 'Đơn gốc', 'Khách hàng', 'SĐT', 'Tổng tiền', 'Số món', 'Ngày tạo', 'Lý do', 'Hoàn bằng', 'Hàng hoàn']);
    expect(rows[1]!.slice(1, 7)).toEqual(['TH-1', 'HD-1', 'Chị Hoa', '0900000001', 33333, 1.5]);
    expect(rows[1]!.slice(8)).toEqual(['rách', words['method.TM'], '1,5 Gói Khăn']);
    expect([rows[2]![3], rows[2]![10]]).toEqual([words.walk_in, '0,1 Gói Tã (Lỗi, hết hạn)']);
    expect([rows[3]![1], rows[3]![5], rows[3]![6]]).toEqual(['Tổng 2 phiếu', 100000, 1.6]);
  });
  it('lý do kèm nhãn quá hạn và số điểm khách còn thiếu', () => {
    expect(reasonText(row({ late: true, points_short: '92' }), t, f)).toBe('rách (quá hạn, còn thiếu 92 điểm)');
    expect([reasonText(row(), t, f), goodsText(row(), t, f)]).toEqual(['rách', '1,5 Gói Khăn']);
  });
});

describe('L3-TRA-QL câu lỗi trả hàng', () => {
  it('hoá đơn mã số thuế, kho hàng lỗi, một tình trạng, khác cửa hàng, quá hạn, lệch nội dung đã duyệt: mỗi mã một câu, không lộ câu máy chủ', () => {
    for (const [code, want] of [['RETURN_TAX_INVOICE', 'kế toán'], ['RETURN_NO_BAD_KHO', 'khai kho'], ['RETURN_BAD_KHO_SELLS', 'kho bán'], ['RETURN_CONDITION', 'một tình trạng'], ['RETURN_EXPIRED', 'Quá hạn'], ['RETURN_REQUEST_MISMATCH', 'đã duyệt'], ['RETURN_REQUEST_NOT_NEEDED', 'trong hạn']] as const) {
      const e = returnError(err(code), t, f);
      expect([e.code, e.title.includes(want)], e.title).toEqual([code, true]);
    }
    expect(returnError(err('RETURN_OTHER_SHOP', { cause: 'OFF', sale_branch: 'CN02' }), t).title).toBe('Đơn mua ở cửa hàng CN02, cửa hàng này không nhận: mời khách ra cửa hàng đã bán, hoặc gửi yêu cầu duyệt');
    expect(returnError(err('RETURN_OTHER_SHOP', { cause: 'TAX_CODE_DIFFERENT', sale_branch: 'CN02' }), t).title).toContain('khác mã số thuế');
    expect(['pending', 'rejected', 'used'].map((status) => returnError(err('RETURN_REQUEST_STATE', { status }), t).title)).toEqual(['Yêu cầu chưa được duyệt', 'Yêu cầu này đã bị từ chối', 'Yêu cầu này đã dùng cho một phiếu hoàn khác']);
    expect(returnError(err('LA_LAM'), t).title).toBe('câu máy chủ');
    expect(returnError(err('RETURN_OTHER_SHOP', { cause: 'MOI' }), t).title).toBe('câu máy chủ');
  });
  it('mất mạng lúc tải: nói rõ hoàn và đổi phải chờ có mạng; lỗi khác giữ câu của nó', () => {
    expect(returnLoadError({ status: 0, code: 'NETWORK_ERROR' }, t).title).toBe('Mất kết nối: hoàn và đổi hàng phải chờ có mạng lại.');
    expect(returnLoadError(err('RETURN_EXPIRED'), t).title).toBe('Quá hạn đổi trả');
  });
  it('tiếng Anh đủ chỗ điền như tiếng Việt', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [k, v] of Object.entries(returnsVi)) expect(holes(returnsEn[k as keyof typeof returnsVi]), k).toEqual(holes(v));
  });
});

describe('L3-TRA-QL bước của hộp hoàn hàng', () => {
  const block = (code: string, approvable = false): Block => ({ code, cause: '', message: `câu ${code}`, approvable });
  const ask = (status: ReturnRequest['status']) => ({ status, request_id: '1' }) as ReturnRequest;
  it('bị chặn vì nhiều lý do thì nêu đủ; lý do xin duyệt được thì mở đường gửi yêu cầu', () => {
    expect(gateOf({ late: true, blocks: [block('A'), block('B'), block('C', true)], requests: [] })).toMatchObject({ step: 'stop', stop: 'câu A. câu B' });
    expect(gateOf({ late: false, blocks: [block('C', true)], requests: [] })).toMatchObject({ step: 'ask', why: 'cross_shop' });
  });
  it('quá hạn: chưa gửi thì xin duyệt, đang chờ, đã duyệt, bị từ chối thì gửi lại được kèm yêu cầu cũ; dùng rồi thì xin lại từ đầu; còn hạn thì lập luôn', () => {
    const at = (...s: ReturnRequest['status'][]) => { const g = gateOf({ late: true, blocks: [], requests: s.map(ask) }); return [g.step, g.request?.status ?? null]; };
    expect([at(), at('pending'), at('approved', 'rejected'), at('rejected'), at('used')]).toEqual([['ask', null], ['wait', 'pending'], ['approved', 'approved'], ['ask', 'rejected'], ['ask', null]]);
    expect(gateOf({ late: false, blocks: [], requests: [ask('approved')] }).step).toBe('direct');
  });
});
