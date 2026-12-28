// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — luật màn Đơn online: phiếu sửa chỉ gửi phần đổi, giá tạm tính, chữ nhật ký, hoá đơn điền sẵn.
import { describe, expect, it } from 'vitest';
import type { OnlineOrder } from '../src/model/online/api';
import { onlineFill } from '../src/model/online/fill';
import { addLine, askOf, botTotal, emptyForm, estimateOf, formOf, formProblem, lineOf, patchOf } from '../src/model/online/form';
import { appointmentIso, eventText, feedbackText, localInput, NOTICES, requestText, sourceText } from '../src/model/online/text';
import { saleT } from '../src/i18n/sale';

const t = saleT('vi');
const o: OnlineOrder = { id: '7', code: 'OL2612270001', branch: 'CN1', waiting: false, source: 'FB', external_ref: null, customer_name: 'Lan', phone: '0900000001', address: '12 Lê Lợi', note: '', ship_fee: '30000.00', status: 'new', status_at: '', cancel_kind: null, cancel_reason: '', sale_id: null, sale_no: null, payment_notice: null, appointment_at: null, appointment_note: '', page_name: 'Page X', agent_name: 'Hoa', assigned_auto: true, assigned_by_name: 'Minh', created_at: '', bom_count: 0, open_requests: 0, open_complaints: 0, unseen: 0, last_feedback: null,
  lines: [{ sku: 'A', name: 'Sữa', unit: 'Lon', qty: '2', price: '100000', item_id: 'ID-A' }, { sku: 'LA', name: '', unit: '', qty: '1.5', price: '10000.5', item_id: null }] };
const SRC = [{ code: 'GAN', name: 'Gần shop', kind: 'offline' }, { code: 'FACEBOOK', name: 'Facebook', kind: 'online' }];

describe('L2-ONLINE-WEB phiếu', () => {
  it('chưa sửa gì thì không gửi gì, kể cả phí ship có số lẻ .00; sửa thì chỉ gửi phần đổi', () => {
    const f = formOf(o);
    expect([f.ship, patchOf(o, f)]).toEqual(['30000', {}]);
    expect(patchOf(o, { ...f, phone: '0900 000 001', ship: '30.000', name: ' Lan ' })).toEqual({});
    expect(patchOf(o, { ...f, address: ' ', ship: '25.000' })).toEqual({ address: '', ship_fee: '25000' });
    expect(patchOf(o, { ...f, lines: f.lines.map((l, i) => (i ? l : { ...l, qty: '3' })) }).lines?.[0]).toMatchObject({ sku: 'A', qty: '3' });
    expect(patchOf(o, { ...f, lines: f.lines.slice(0, 1) })).toEqual({ lines: [{ sku: 'A', name: 'Sữa', unit: 'Lon', qty: '2', price: '100000' }] });
  });
  it('chọn lại mã đã có thì cộng một; phiếu báo chỗ sai đầu tiên', () => {
    const milk = lineOf({ item_id: 'x', sku: 'A', barcodes: [], name: 'Sữa', tax_code: 'R08', qty_available: '1', units: [{ unit: 'Lon', ratio: '1', price_gross: '100000' }] });
    const f = addLine(addLine(emptyForm(), milk), milk), ok = { ...f, phone: '0900.000.001' };
    expect(f.lines).toEqual([{ key: 0, item: milk, qty: '2' }]);
    expect([formProblem(f), formProblem({ ...ok, lines: [] }), formProblem(ok), ...['0', '', '-1', '1,5', '0.000'].map((qty) => formProblem({ ...ok, lines: [{ ...f.lines[0]!, qty }] }))]).toEqual(['ol_bad_phone', 'ol_no_line', null, ...Array(5).fill('ol_bad_qty')]);
  });
});
describe('L2-ONLINE-WEB tiền tạm tính', () => {
  it('hỏi giá theo kênh của đơn, bỏ mã không có trong danh mục; bot báo khác giá cửa hàng thì đánh dấu', () => {
    expect(askOf(o, 'Q1', SRC)).toMatchObject({ quay: 'Q1', lines: [{ item_id: 'ID-A', qty: '2', unit: 'Lon' }], source: 'FACEBOOK', partner_phone: '0900000001' });
    expect(askOf({ ...o, lines: [o.lines[1]!] }, 'Q1', SRC)).toBeNull();
    expect(botTotal(o)).toBe('215000.75');
    const line = { line_key: 'ol0', item_id: 'ID-A', sku: 'A', name: 'Sữa', unit: 'Lon', qty: '2', unit_price_gross: '100000', discount_gross: '20000', tax_code: 'R08', gross: '180000', net: '0', tax: '0', is_gift: false };
    const q = { quay: 'Q1', lines: [line, { ...line, line_key: 'g', name: 'Khăn', discount_gross: '0', gross: '0', is_gift: true }], totals: { before_tax: '0', tax: '0', total: '180000' } };
    expect(estimateOf(o, q)).toMatchObject({ gross: '200000', discount: '20000', total: '180000', sum: '210000', differs: true, lines: [{ amount: '200000', gift: false }, { amount: '0', gift: true }] });
    expect(estimateOf({ ...o, lines: [{ ...o.lines[0]!, price: '90000' }] }, q).differs).toBe(false);
  });
});
describe('L2-ONLINE-WEB chữ', () => {
  it('nguồn đơn, dấu khách phản hồi, giờ hẹn', () => {
    expect([sourceText(o, t), sourceText({ ...o, source: 'tay', page_name: '', agent_name: '', assigned_auto: false }, t)]).toEqual(['FB · Page X · Hoa · tự chia: Minh', 'Lập tay']);
    expect([feedbackText(o, t), feedbackText({ unseen: 1, last_feedback: 'lines_changed' }, t), feedbackText({ unseen: 3, last_feedback: 'la' }, t)]).toEqual(['', 'Khách vừa sửa hàng', 'Khách vừa phản hồi (+2)']);
    const now = Date.parse('2026-12-27T03:00:00Z');
    expect([appointmentIso('', now), appointmentIso('2026-12-27T10:00', now), appointmentIso('2026-12-27T10:01', now), localInput(now)]).toEqual([{ error: 'ol_pick_time' }, { error: 'ol_time_past' }, { iso: '2026-12-27T03:01:00.000Z' }, '2026-12-27T10:00']);
  });
  it('nhật ký nói ai làm gì; yêu cầu của khách đọc được; câu mẫu có tên hàng', () => {
    const e = (kind: string, data: Record<string, unknown>, side = 'shop') => eventText({ kind, data, side, actor_name: 'Lan' }, t);
    expect([e('cancelled', { kind: 'bom', reason: 'không nhận' }), e('assigned', { from: '', to: 'CN1', auto: true }), e('assigned', { from: 'CN1', to: 'CN2', note: 'hết hàng' }), e('note', { text: 'giao tối' }, 'bot'), e('request_resolved', { accepted: false }), e('rescheduled', { at: '2026-12-27T03:00:00Z', note: 'gọi lại' }), e('viec-la', {})])
      .toEqual(['Lan: Huỷ (Khách bom hàng) — không nhận', 'Lan: Tự chia theo bot cho cửa hàng CN1', 'Lan: Chuyển đơn từ cửa hàng CN1 sang CN2 — hết hàng', 'Bot: Khách nhắn — giao tối', 'Lan: Từ chối yêu cầu', 'Lan: Hẹn 10:00 27/12 — gọi lại', 'Lan: viec-la']);
    expect(requestText({ kind: 'update', payload: { address: '9 A', lines: [{ sku: 'A', qty: '3' }] } }, t)).toBe('Xin sửa địa chỉ: 9 A · hàng: A × 3');
    expect(requestText({ kind: 'cancel', payload: { reason: 'đổi ý' } }, t)).toContain('tính khách bom hàng');
    expect(NOTICES.filter((n) => n.item).map((n) => n.text('Sữa'))).toEqual([expect.stringContaining('sản phẩm Sữa hiện tạm hết hàng')]);
  });
});
describe('L2-ONLINE-WEB hoá đơn điền sẵn', () => {
  it('hàng có trong danh mục, khách, kênh, phí ship, ghi chú; mã lạ báo riêng; không còn hàng nào thì không lập', () => {
    expect(onlineFill({ ...o, customer_name: ' ', note: 'gọi trước', payment_notice: { amount: '200000', reference: 'FT1', method: '', note: '', file_id: null, at: '' } }, SRC)).toEqual({ online_id: '7', lines: [{ item_id: 'ID-A', unit: 'Lon', qty: '2' }], customer: { name: 'Khách online', phone: '0900000001' }, source: 'FACEBOOK', ship: '30000.00', missing: ['LA'], notice: { amount: '200000', reference: 'FT1' }, note: 'Đơn online OL2612270001 · Giao: 12 Lê Lợi · gọi trước' });
    expect(onlineFill({ ...o, lines: [o.lines[1]!] }, SRC)).toBeNull();
  });
});
