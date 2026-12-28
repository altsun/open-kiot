// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — quy tắc phiếu chuyển kho. Kỳ vọng chép tay từ open-ketoan@e387cf7f4 phieu-chuyen-kho.ts (756, 1011, 1042, 1052, 218)
//   và open-pos@104b3075 react/src/api/khoChuyenKetoan.ts, không tính từ hàm đang thử.
import { describe, expect, it } from 'vitest';
import { assertStep, canStep, pendingQty, planReturn, planSettle, planReceipt, previousRoundKey, roundKey, shipBlockedFor, statusOf, transferLabel, TransferRuleError, type TransferStatus, type TransferStep } from '../src/index.js';

const L = [{ lineKey: 'a', qty: '3' }, { lineKey: 'b', qty: '0.5' }];
const loi = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof TransferRuleError ? `${e.kind}:${e.code}` : String(e); } return 'không lỗi'; };

describe('L4-CHUYEN-KHO quy tắc phiếu chuyển kho', () => {
  it('bảng bước được phép theo trạng thái; bước khác bị chặn kèm việc phải làm trước', () => {
    const BANG: Record<TransferStatus, TransferStep[]> = {
      draft: ['edit', 'ship', 'cancel'], shipped: ['receive', 'reject', 'cancel', 'settle', 'unship'], receiving: ['receive', 'unreceive', 'cancel', 'return', 'settle'], received: ['unreceive', 'cancel', 'return'], rejected: ['restore'], cancelled: [],
    };
    for (const [s, duoc] of Object.entries(BANG) as [TransferStatus, TransferStep[]][]) {
      for (const b of ['edit', 'ship', 'receive', 'unreceive', 'reject', 'cancel', 'return', 'settle', 'unship', 'restore'] as const) {
        expect(canStep(s, b), `${s}/${b}`).toBe(duoc.includes(b));
        expect(loi(() => assertStep(s, b)), `${s}/${b}`).toBe(duoc.includes(b) ? 'không lỗi' : 'state:TRANSFER_STATE');
      }
    }
    expect(() => assertStep('draft', 'receive')).toThrow('chưa duyệt xuất');
    expect(() => assertStep('received', 'reject')).toThrow('bỏ xác nhận nhận trước');
    expect(() => assertStep('received', 'receive')).toThrow('đã nhận đủ');
    expect(() => assertStep('received', 'unship')).toThrow('bên nhận bỏ nhận trước');
    expect(() => assertStep('cancelled', 'restore')).toThrow('đã bị từ chối');
  });

  it('khoá dòng theo đợt xuất: đợt đầu giữ nguyên khoá dòng, khoá lần nhận không lẫn với khoá đợt', () => {
    expect([roundKey(1, 'a'), roundKey(2, 'a'), roundKey(3, 'x2')]).toEqual(['a', 'x2:a', 'x3:x2']);
    expect(['a', '2:a', 'bo:2:a', 'x2', 'x2:a', 'x3:a', 'x12:x2'].map(previousRoundKey)).toEqual([null, null, null, null, 'a', 'x2:a', 'x11:x2']);
  });

  it('người lập, người sửa gần nhất không tự duyệt xuất', () => {
    expect(shipBlockedFor({ createdBy: 'u:a', editedBy: 'u:b' }, 'u:a')).toContain('người lập');
    expect(shipBlockedFor({ createdBy: 'u:a', editedBy: 'u:b' }, 'u:b')).toContain('sửa phiếu gần nhất');
    expect(shipBlockedFor({ createdBy: 'u:a', editedBy: 'u:b' }, 'u:c')).toBeNull();
  });

  it('nhận thiếu: phần còn lại vẫn chờ; dòng không gửi nhận hết; dòng gửi 0 thì chưa nhận', () => {
    expect(planReceipt(L, [], [])).toEqual(L);
    expect(planReceipt(L, [], [{ lineKey: 'a', qty: '1.2500' }])).toEqual([{ lineKey: 'a', qty: '1.25' }, { lineKey: 'b', qty: '0.5' }]);
    const lan1 = planReceipt(L, [], [{ lineKey: 'a', qty: '1' }, { lineKey: 'b', qty: '0' }]);
    expect(lan1).toEqual([{ lineKey: 'a', qty: '1' }]);
    expect(statusOf(L, lan1)).toBe('receiving');
    expect(Object.fromEntries(pendingQty(L, lan1))).toEqual({ a: '2', b: '0.5' });
    expect(planReceipt(L, lan1, [])).toEqual([{ lineKey: 'a', qty: '2' }, { lineKey: 'b', qty: '0.5' }]);
    expect([statusOf(L, []), statusOf(L, L)]).toEqual(['shipped', 'received']);
  });

  it('nhận vượt số còn chờ, dòng lạ, dòng trùng, không có số nào ⇒ chặn', () => {
    expect(loi(() => planReceipt(L, [], [{ lineKey: 'a', qty: '3.0001' }]))).toBe('input:OVER_RECEIPT');
    expect(loi(() => planReceipt(L, [{ lineKey: 'a', qty: '2' }], [{ lineKey: 'a', qty: '2' }]))).toBe('input:OVER_RECEIPT');
    expect(loi(() => planReceipt(L, [], [{ lineKey: 'x', qty: '1' }]))).toBe('input:LINE_UNKNOWN');
    expect(loi(() => planReceipt(L, [], [{ lineKey: 'a', qty: '1' }, { lineKey: 'a', qty: '1' }]))).toBe('input:LINE_DUPLICATE');
    expect(loi(() => planReceipt(L, [], [{ lineKey: 'a', qty: '-1' }]))).toBe('input:QTY_INVALID');
    expect(loi(() => planReceipt(L, [], L.map((l) => ({ ...l, qty: '0' }))))).toBe('input:NOTHING_RECEIVED');
    expect(loi(() => planReceipt(L, L, []))).toBe('input:NOTHING_RECEIVED');
  });

  it('mọi cách chia 0..4 thành các lần nhận: đã nhận + còn chờ = số xuất, chỉ "đã nhận" khi hết chờ', () => {
    let ca = 0;
    const di = (da: { lineKey: string; qty: string }[], tong: number) => {
      ca++;
      const con = pendingQty([{ lineKey: 'a', qty: '4' }], da).get('a')!;
      expect(Number(con) + tong).toBe(4);
      expect(statusOf([{ lineKey: 'a', qty: '4' }], da)).toBe(tong === 0 ? 'shipped' : tong === 4 ? 'received' : 'receiving');
      for (let q = 1; q <= 5 - tong; q++) {
        const f = () => planReceipt([{ lineKey: 'a', qty: '4' }], da, [{ lineKey: 'a', qty: String(q) }]);
        if (tong + q > 4) expect(loi(f)).toBe('input:OVER_RECEIPT'); else di([...da, ...f()], tong + q);
      }
    };
    di([], 0);
    expect(ca).toBe(16); // 1 + tổng số hợp thành có thứ tự của 1..4 = 1 + 1 + 2 + 4 + 8
  });

  it('phiếu trả ≤ đã nhận trừ các phiếu trả còn hiệu lực; phần chưa nhận không trả được', () => {
    const da = [{ lineKey: 'a', qty: '2' }, { lineKey: 'a', qty: '0.5' }], cu = [{ lineKey: 'a', qty: '1' }];
    expect(planReturn(L, da, cu, [{ lineKey: 'a', qty: '1.50' }])).toEqual([{ lineKey: 'a', qty: '1.5' }]);
    expect(loi(() => planReturn(L, da, cu, [{ lineKey: 'a', qty: '1.5001' }]))).toBe('input:OVER_RETURN'); expect(loi(() => planReturn(L, da, cu, [{ lineKey: 'b', qty: '1' }]))).toBe('input:OVER_RETURN');
    expect(loi(() => planReturn(L, da, cu, [{ lineKey: 'x', qty: '1' }]))).toBe('input:LINE_UNKNOWN'); expect(loi(() => planReturn(L, da, cu, [{ lineKey: 'a', qty: '0' }]))).toBe('input:QTY_INVALID');
    expect(loi(() => planReturn(L, da, [], [{ lineKey: 'a', qty: '1' }, { lineKey: 'a', qty: '1' }]))).toBe('input:LINE_DUPLICATE');
  });

  it('biên bản ≤ số còn chờ; cả phiếu quay về kho gửi thì phải từ chối, mất cả phiếu thì lập được', () => {
    const M1 = [{ lineKey: 'a', qty: '3' }], d = (qty: string, cause: 'returned' | 'transit_loss') => [{ lineKey: 'a', qty, cause }];
    expect(planSettle(M1, [{ lineKey: 'a', qty: '1' }], [], d('2.0', 'returned'))).toEqual([{ lineKey: 'a', qty: '2', cause: 'returned' }]);
    expect(loi(() => planSettle(M1, [{ lineKey: 'a', qty: '1' }], [], d('2.0001', 'returned')))).toBe('input:OVER_SETTLE');
    expect(loi(() => planSettle(M1, [], [], d('3', 'returned')))).toBe('state:ALL_BACK'); expect(loi(() => planSettle(M1, [{ lineKey: 'a', qty: '1' }], [{ lineKey: 'a', qty: '1' }], d('2', 'returned')))).toBe('state:ALL_BACK');
    expect(planSettle(M1, [], [], d('3', 'transit_loss')).length).toBe(1);
  });

  it('chữ trạng thái theo phía xem như màn open-pos', () => {
    expect((['in', 'out'] as const).map((s) => transferLabel('shipped', s).label)).toEqual(['Chờ nhận', 'Đang chuyển']);
    expect((['draft', 'receiving', 'received', 'rejected', 'cancelled'] as const).map((s) => transferLabel(s, 'in').label)).toEqual(['Nháp', 'Đang nhận', 'Đã nhận', 'Bị từ chối', 'Đã huỷ']);
  });
});
