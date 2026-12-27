// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:12 PM Johnny Chu - Chu Hoàng Anh] L4-XLS — test đọc .xls nhị phân: tệp thật do thư viện SheetJS ghi, và các bản ghi dựng tay cho phần Excel hay dùng (RK, MULRK, công thức, chữ bị cắt giữa hai bản ghi).
import { describe, expect, it } from 'vitest';
import { readBook } from '../src/model/stock/workbook';
import { readBiff } from '../src/model/stock/xls';
import { XLS_EXCEL95, XLS_NHO, XLS_SST } from './xls-mau';

type So = [number, number]; // [số byte, giá trị]
const b = (...x: (So | string | Uint8Array)[]) => Buffer.concat(x.map((v) => { if (typeof v === 'string') return Buffer.from(v, 'latin1'); if (v instanceof Uint8Array) return Buffer.from(v); const o = Buffer.alloc(v[0]); if (v[0] === 8) o.writeDoubleLE(v[1]); else if (v[0] === 4) o.writeInt32LE(v[1]); else o.writeUIntLE(v[1], 0, v[0]); return o; }));
const rec = (id: number, ...x: Parameters<typeof b>) => { const d = b(...x); return b([2, id], [2, d.length], d); };
const BOF = rec(0x809, [2, 0x600], [2, 5]), EOF = rec(0x0a), rk = (n: number) => (n << 2) | 2;
/** Sổ hai trang: trang đầu là biểu đồ (bỏ qua), trang sau có dữ liệu. */
function so(sst: Uint8Array[], ...cells: Uint8Array[]) {
  const trang = (at: number, loai: number) => rec(0x85, [4, at], [1, 0], [1, loai], [1, 1], [1, 0], 'T'), dai = b(BOF, trang(0, 2), trang(0, 0), ...sst, EOF).length;
  return new Uint8Array(b(BOF, trang(0, 2), trang(dai, 0), ...sst, EOF, BOF, ...cells, EOF));
}

describe('L4-XLS', () => {
  it('tệp .xls thật: trang đầu, mã chữ giữ số 0 đầu, chữ Việt, số lẻ, số âm, ô và dòng trống đúng chỗ', async () => {
    expect(await readBook(XLS_NHO)).toEqual([['Mã hàng', 'Tên hàng', 'Kệ', 'SL'], ['0012', 'Sữa bột 900g', 'Tủ kính', '1.5'], ['8930000000017', '', '', '250000'], [], ['A&B', '<x>', '', '-0.25']]);
    expect(await readBook(XLS_SST)).toEqual([['Mã hàng', 'Kệ'], ['0012', 'Dãy A'], ['0013', 'Dãy A']]);
  });
  it('số nén của Excel: nguyên, chia 100, số thực, nhiều ô một bản ghi; công thức ra số và ra chữ', () => {
    const thuc = Buffer.alloc(8); thuc.writeDoubleLE(0.5);
    expect(readBiff(so([], rec(0x27e, [2, 0], [2, 1], [2, 0], [4, rk(-7)]), rec(0x27e, [2, 0], [2, 2], [2, 0], [4, rk(1234) | 1]), rec(0x27e, [2, 0], [2, 3], [2, 0], [4, thuc.readInt32LE(4)]),
      rec(0xbd, [2, 1], [2, 0], [2, 0], [4, rk(5)], [2, 0], [4, rk(6)], [2, 1]),
      rec(0x06, [2, 2], [2, 0], [2, 0], [8, 3.25], [2, 0], [4, 0]), rec(0x06, [2, 2], [2, 1], [2, 0], [2, 0], [4, 0], [2, 0xffff], [2, 0], [4, 0]), rec(0x207, [2, 2], [1, 0], 'ok'))))
      .toEqual([['', '-7', '12.34', '0.5'], ['5', '6'], ['3.25', 'ok']]);
  });
  it('bảng chữ dài quá một bản ghi: chữ bị cắt ngang đổi cỡ giữa chừng, phần định dạng và phiên âm bỏ qua', () => {
    const sst = [rec(0xfc, [4, 3], [4, 3], [2, 4], [1, 0], 'ab'), rec(0x3c, [1, 1], [2, 0x111], [2, 0x1ecf], [2, 2], [1, 8 | 4], [2, 1], [4, 3], 'xy', [4, 0]), rec(0x3c, 'zzz', [2, 1], [1, 0], 'c')];
    const o = (r: number, i: number) => rec(0xfd, [2, r], [2, 0], [2, 0], [4, i]);
    expect(readBiff(so(sst, o(0, 0), o(1, 1), o(2, 2)))).toEqual([['abđỏ'], ['xy'], ['c']]);
  });
  it('biểu đồ nằm trong trang không lẫn vào dữ liệu', () => {
    expect(readBiff(so([], rec(0x204, [2, 0], [2, 0], [2, 0], [2, 1], [1, 0], 'A'), BOF, rec(0x204, [2, 0], [2, 0], [2, 0], [2, 1], [1, 0], 'B'), EOF, rec(0x204, [2, 1], [2, 0], [2, 0], [2, 1], [1, 0], 'C')))).toEqual([['A'], ['C']]);
  });
  it('Excel 95, có mật khẩu: nhắc lưu lại; tệp hỏng: báo không đọc được', async () => {
    const loi = (x: Uint8Array) => readBook(x).then(() => 'đọc được', (e: { code: string }) => e.code);
    expect(readBiff(so([rec(0x2f, [2, 1])]))).toBeNull();
    expect([await loi(XLS_EXCEL95), await loi(XLS_NHO.subarray(0, 700)), await loi(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))]).toEqual(['xls_old', 'broken', 'broken']);
  });
});
