// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — màn duyệt đơn bán lúc mất mạng: địa chỉ, câu chữ của mọi lý do, phần chênh, vì sao chưa duyệt được, câu báo lỗi.
import { describe, expect, it, vi } from 'vitest';
import { REASONS as SERVER_REASONS } from '../../api/src/ban-mat-mang/ly-do';
import { KIOT_ROLES } from '../../api/src/authz';
import { saleT } from '../src/i18n/sale';
import { approveProblem, badRange, blockedBy, canApprove, filterHash, filterOf, gapOf, gapText, isLateHash, isReviewHash, reasonName, reasonText, reviewApi, reviewOnly, REASONS, REVIEW_HASH, type Filter } from '../src/model/offline-review/api';

const t = saleT('vi'), en = saleT('en'), f = { locale: 'vi-VN' };
const perms = (key: string) => KIOT_ROLES.find((r) => r.key === key)!.permissions as readonly string[];

describe('P-OFF-DUYET-MAN', () => {
  it('mọi mã lý do của máy chủ đều có tên và câu giải thích ở cả hai tiếng; mã lạ thì dùng câu của máy chủ', () => {
    expect([...REASONS]).toEqual([...SERVER_REASONS]);
    for (const reason of SERVER_REASONS) for (const x of [t, en]) {
      const r = { reason, message: 'câu máy chủ' }, words = [reasonName(r, x), reasonText(r, x)];
      for (const w of words) { expect(w).not.toContain('om_'); expect(w).not.toBe('câu máy chủ'); expect(w).not.toContain(reason); }
    }
    expect([reasonName({ reason: 'MA_MOI', message: 'câu máy chủ' }, t), reasonText({ reason: 'MA_MOI', message: 'câu máy chủ' }, en)]).toEqual(['câu máy chủ', 'câu máy chủ']);
  });

  it('bộ lọc đi vòng qua địa chỉ không mất gì; địa chỉ gõ sai thì về mặc định', () => {
    const x: Filter = { status: 'all', from: '2026-12-01', to: '2026-12-31', branch: 'CN01', q: 'Chị Hoa & 0900' };
    expect(filterOf(filterHash(x))).toEqual(x);
    const none: Filter = { status: 'pending', from: '', to: '', branch: '', q: '' };
    expect([filterHash(none), filterOf(REVIEW_HASH), filterOf(`${REVIEW_HASH}?tt=xoa&tu=hom-qua`)]).toEqual([REVIEW_HASH, none, none]);
    expect([badRange(x), badRange({ from: '2026-12-31', to: '2026-12-01' }), badRange({ from: '2026-12-31', to: '' })]).toEqual([false, true, false]);
    expect(['#/duyet-mat-mang', '#/duyet-mat-mang?q=1', '#/duyet-mat-mang/ca', '#/duyet-mat-mang-khac', '#/don-hang'].map((h) => [isReviewHash(h), isLateHash(h)])).toEqual([[true, false], [true, false], [true, true], [false, false], [false, false]]);
  });

  it('phần chênh: đã thu trừ số máy chủ tính; không tính lại được thì để trống, không coi là khớp', () => {
    const show = (v: string) => v;
    expect(gapOf({ total: '90000', recomputed_total: '100000' })).toBe('-10000');
    expect([gapText('-10000', show), gapText('5000', show), gapText('0', show), gapText(gapOf({ total: '90000', recomputed_total: null }), show)]).toEqual(['-10000', '+5000', '0', '—']);
  });

  it('chưa duyệt được: người có quyền thì vì chính họ bán, người không có quyền thì chỉ xem', () => {
    const p = { review_status: 'pending' as const };
    expect([blockedBy({ ...p, can_approve: true }, true), blockedBy({ ...p, can_approve: false }, true), blockedBy({ ...p, can_approve: false }, false), blockedBy({ review_status: 'approved', can_approve: false }, true)]).toEqual([null, 'own', 'no_right', null]);
  });

  it('vai nào thấy mục này: cửa hàng trưởng và kế toán; chỉ kế toán vào thẳng màn duyệt', () => {
    const see = ['kiot_thu_ngan', 'kiot_quan_ly', 'kiot_ke_toan'].map((k) => [canApprove(perms(k)), reviewOnly(perms(k))]);
    expect(see).toEqual([[false, false], [true, false], [true, true]]);
    expect([canApprove(undefined), reviewOnly(undefined)]).toEqual([false, false]);
  });

  it('lỗi khi duyệt: câu nêu ai duyệt được; mất mạng thì cho bấm lại; đơn đã đổi thì đọc lại danh sách', () => {
    const own = approveProblem({ status: 403, code: 'FORBIDDEN', message: 'x', details: { code: 'OFFLINE_SELF_APPROVE' } }, t, f);
    expect(own).toMatchObject({ code: 'OFFLINE_SELF_APPROVE', retry: false }); expect(own.text).toContain('kế toán');
    expect(approveProblem(new TypeError('Failed to fetch'), t, f)).toMatchObject({ retry: true, stale: false });
    expect(approveProblem({ status: 502, code: 'INTERNAL_ERROR' }, t, f).retry).toBe(true);
    expect(approveProblem({ status: 409, code: 'CONFLICT', details: { code: 'OFFLINE_NOT_PENDING' } }, t, f)).toMatchObject({ retry: false, stale: true });
    expect(approveProblem({ status: 404, code: 'NOT_FOUND', message: 'x' }, t, f)).toMatchObject({ retry: false, stale: true });
    expect(approveProblem({ status: 403, code: 'FORBIDDEN', message: 'Thiếu quyền' }, t, f).retry).toBe(false);
  });

  it('ô lọc trống thì không gửi; ghi chú cắt khoảng trắng', async () => {
    const call = vi.fn(async () => ({ items: [], next_cursor: null, pending: 3 })), api = reviewApi(call);
    await api.list({ status: 'pending', from: '', to: '', branch: '', q: '  ' }, null);
    expect(call).toHaveBeenLastCalledWith('kiot.offline.list', { status: 'pending', limit: 50 }, expect.anything());
    expect(await api.pending()).toBe(3);
    await api.approve('kiot.sale:X', '  đã xem ');
    expect(call).toHaveBeenLastCalledWith('kiot.offline.approve', { sale_id: 'kiot.sale:X', note: 'đã xem' }, expect.anything());
  });
});
