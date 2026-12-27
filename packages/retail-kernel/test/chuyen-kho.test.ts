// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — quy tắc phiếu chuyển kho. Kỳ vọng chép tay từ open-ketoan@e387cf7f4 phieu-chuyen-kho.ts (756, 1011, 1042, 1052, 218)
//   và open-pos@104b3075 react/src/api/khoChuyenKetoan.ts, không tính từ hàm đang thử.
import { describe, expect, it } from 'vitest';
import { assertStep, canStep, pendingQty, planReceipt, shipBlockedFor, statusOf, transferLabel, TransferRuleError, type TransferStatus, type TransferStep } from '../src/index.js';

const L = [{ lineKey: 'a', qty: '3' }, { lineKey: 'b', qty: '0.5' }];
const loi = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof TransferRuleError ? `${e.kind}:${e.code}` : String(e); } return 'không lỗi'; };

describe('L4-CHUYEN-KHO quy tắc phiếu chuyển kho', () => {
  it('bảng bước được phép theo trạng thái; bước khác bị chặn kèm việc phải làm trước', () => {
    const BANG: Record<TransferStatus, TransferStep[]> = {
      draft: ['edit', 'ship', 'cancel'], shipped: ['receive', 'reject', 'cancel'], receiving: ['receive', 'unreceive', 'cancel'], received: ['unreceive', 'cancel'], rejected: [], cancelled: [],
    };
    for (const [s, duoc] of Object.entries(BANG) as [TransferStatus, TransferStep[]][]) {
      for (const b of ['edit', 'ship', 'receive', 'unreceive', 'reject', 'cancel'] as const) {
        expect(canStep(s, b), `${s}/${b}`).toBe(duoc.includes(b));
        expect(loi(() => assertStep(s, b)), `${s}/${b}`).toBe(duoc.includes(b) ? 'không lỗi' : 'state:TRANSFER_STATE');
      }
    }
    expect(() => assertStep('draft', 'receive')).toThrow('chưa duyệt xuất');
    expect(() => assertStep('received', 'reject')).toThrow('bỏ xác nhận nhận trước');
    expect(() => assertStep('received', 'receive')).toThrow('đã nhận đủ');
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

  it('chữ trạng thái theo phía xem như màn open-pos', () => {
    expect((['in', 'out'] as const).map((s) => transferLabel('shipped', s).label)).toEqual(['Chờ nhận', 'Đang chuyển']);
    expect((['draft', 'receiving', 'received', 'rejected', 'cancelled'] as const).map((s) => transferLabel(s, 'in').label)).toEqual(['Nháp', 'Đang nhận', 'Đã nhận', 'Bị từ chối', 'Đã huỷ']);
  });
});
