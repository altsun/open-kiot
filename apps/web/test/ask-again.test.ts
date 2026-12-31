// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 07:14 PM Johnny Chu - Chu Hoàng Anh] MM-7 — lần tìm mã quét không có trả lời thì hỏi lại, để món khách mua không rơi khỏi giỏ.
import { expect, it } from 'vitest';
import { askAgain } from '../src/model/ask-again';

const chay = async (loi: unknown[]) => {
  const cho: number[] = []; let goi = 0;
  const kq = await askAgain(async () => { const e = loi[goi++]; if (e !== undefined) throw e; return 'có'; }, [5, 9], async (ms) => { cho.push(ms); }).catch((e: unknown) => ({ nem: e }));
  return { kq, goi, cho };
};
const mang = { status: 0, code: 'NETWORK_ERROR' }, het = new DOMException('x', 'TimeoutError'), may = { status: 503, code: 'X' }, tuChoi = { status: 403, code: 'FORBIDDEN' };

it('không có trả lời, hết giờ, máy chủ lỗi thì hỏi lại đúng số lần rồi mới báo lỗi cuối', async () => {
  expect(await chay([mang])).toEqual({ kq: 'có', goi: 2, cho: [5] });
  expect(await chay([het, may])).toEqual({ kq: 'có', goi: 3, cho: [5, 9] });
  expect(await chay([mang, mang, het, undefined])).toEqual({ kq: { nem: het }, goi: 3, cho: [5, 9] });
});
it('máy chủ trả lời là không thì báo ngay, không hỏi lại', async () => {
  expect(await chay([tuChoi])).toEqual({ kq: { nem: tuChoi }, goi: 1, cho: [] });
});
