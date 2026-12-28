// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — ô gõ khớp danh mục, diễn giải tự điền, kiểm phiếu trước khi gửi.
import { describe, expect, it } from 'vitest';
import { resolveOption, startDraft, toBody, withFrom, type Draft } from '../src/model/fund/transfer';
import type { Transfer, TransferForm } from '../src/model/fund/transfer-api';
import { editTransferHash, isFundHash, isTransferHash, NEW_TRANSFER_HASH, transferOf } from '../src/model/route';

const s: TransferForm = {
  tills: [{ code: 'Q1', name: 'Quầy 1', branch: 'CN1', open: true }],
  branches: [{ code: 'CN1', name: 'Cửa hàng Đống Đa' }, { code: 'HO', name: 'Văn phòng' }], banks: [{ code: 'VCB', name: 'Vietcombank' }],
  reasons_payment: [{ code: 'CPCT', name: 'Chi' }], reasons_receipt: [{ code: 'TPCT', name: 'Thu' }], shifts: ['Ca 1', 'Ca 2'], catalog_ready: true,
  defaults: { from_code: 'CN1', shift: 'Ca 2', date: '2026-12-27', reason_code: 'CPCT', recv_reason_code: 'TPCT', description: 'CN1 Cửa hàng Đống Đa nộp tiền doanh số ngày 27/12/2026' }, editing: null,
};
const saved = { from_code: 'HO', to_code: 'CN1', from_bank: 'VCB', to_bank: '', amount: '150500', shift: 'Ca 1', reason_code: 'CPNH', recv_reason_code: 'TPCT', description: 'tay', can_edit: true } as Transfer;

describe('L1-CHUYEN-TIEN ô gõ', () => {
  it('khớp mã, tên hoặc nhãn, không phân biệt dấu và hoa thường; gõ dở thì chưa khớp', () => {
    expect(['cn1', 'cua hang dong da', 'CN1 — Cửa hàng Đống Đa', ' ho ', 'cua hang', ''].map((q) => resolveOption(s.branches, q)?.code ?? null)).toEqual(['CN1', 'CN1', 'CN1', 'HO', null, null]);
  });
  it('phiếu mới lấy mặc định máy chủ; đổi chi nhánh gửi thì diễn giải đổi theo, tự gõ rồi thì giữ', () => {
    const d = startDraft(s);
    expect(d).toMatchObject({ from: 'CN1 — Cửa hàng Đống Đa', to: '', amount: null, shift: 'Ca 2', note: s.defaults.description });
    expect(withFrom(d, s, 'HO').note).toBe('HO Văn phòng nộp tiền doanh số ngày 27/12/2026');
    expect(withFrom(d, s, 'H').note).toBe('');
    expect(withFrom({ ...d, note: 'của tôi', noteTyped: true }, s, 'HO').note).toBe('của tôi');
  });
  it('phiếu sửa giữ nguyên nội dung đã lưu; phiếu đã khoá thì là phiếu mới', () => {
    expect(startDraft({ ...s, editing: saved })).toMatchObject({ from: 'HO — Văn phòng', to: 'CN1 — Cửa hàng Đống Đa', fromBank: 'VCB — Vietcombank', toBank: '', amount: '150500', shift: 'Ca 1', reason: 'CPNH', note: 'tay', noteTyped: true });
    expect(startDraft({ ...s, editing: { ...saved, can_edit: false } })).toEqual(startDraft(s));
  });
});

describe('L1-CHUYEN-TIEN kiểm phiếu', () => {
  const d: Draft = { ...startDraft(s), to: 'HO', amount: '150500' };
  it('đủ thì ra dữ liệu gửi theo mã; ngân hàng để trống là tiền mặt', () => {
    expect(toBody({ ...d, toBank: 'vietcombank' }, s)).toEqual({ body: { from_code: 'CN1', to_code: 'HO', from_bank: '', to_bank: 'VCB', amount: '150500', shift: 'Ca 2', reason_code: 'CPCT', recv_reason_code: 'TPCT', description: s.defaults.description } });
  });
  it('thiếu chi nhánh, trùng nhau, số tiền 0, ngân hàng lạ thì báo đúng lỗi', () => {
    const bad = (x: Partial<Draft>) => toBody({ ...d, ...x }, s);
    expect([bad({ from: 'xx' }), bad({ to: '' }), bad({ to: 'cn1' }), bad({ amount: null }), bad({ amount: '0' }), bad({ fromBank: 'Viet' }), bad({ toBank: 'Viet' })])
      .toEqual(['ct_need_from', 'ct_need_to', 'ct_same', 'ct_need_amount', 'ct_need_amount', 'ct_bad_bank', 'ct_bad_bank'].map((issue) => ({ issue })));
  });
});

// [2026-12-28 06:03 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN
it('chi nhánh gửi nhiều quầy: tiền mặt phải chọn két, mặc định quầy đang đứng; rút từ ngân hàng hoặc chi nhánh một quầy thì không hỏi', () => {
  const two = { ...s, tills: [...s.tills, { code: 'Q2', name: 'Quầy 2', branch: 'CN1', open: true }, { code: 'Q9', name: 'Quầy 9', branch: 'HO', open: true }] };
  const body = (d: Draft) => { const r = toBody({ ...d, to: 'HO', amount: '1000' }, two); return 'issue' in r ? r.issue : r.body.quay; };
  expect([body(startDraft(two)), body(startDraft(two, 'Q9')), body(startDraft(two, 'Q2')), body({ ...startDraft(two), fromBank: 'VCB' })]).toEqual(['ct_need_till', 'ct_need_till', 'Q2', undefined]);
  const one = toBody({ ...startDraft(s, 'Q1'), to: 'HO', amount: '1000' }, s);
  expect('body' in one && 'quay' in one.body).toBe(false);
  expect(startDraft({ ...two, editing: { ...saved, quay: 'Q2' } }, 'Q1').till).toBe('Q2');
});

it('L1-CHUYEN-TIEN địa chỉ: danh sách, lập mới, sửa một phiếu', () => {
  expect([transferOf('#/chuyen-tien'), transferOf(NEW_TRANSFER_HASH), transferOf(editTransferHash('kiot.cash-transfer:01'))]).toEqual([{ form: false, edit: null }, { form: true, edit: null }, { form: true, edit: 'kiot.cash-transfer:01' }]);
  expect([isTransferHash('#/chuyen-tien?tao=1'), isTransferHash('#/chuyen-kho'), isFundHash('#/chuyen-tien')]).toEqual([true, false, false]);
});
