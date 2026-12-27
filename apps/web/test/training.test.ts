// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — địa chỉ của màn Đào tạo.
import { expect, it } from 'vitest';
import { isTrainingHash, trainingAt, trainingHash, videoUrl, type Training } from '../src/model/training';

const items = ['A', 'B.1'].map((code): Training => ({ code, title: code, type: '', tabs: [] }));
it('địa chỉ giữ bài đang xem; không chọn hoặc bài đã bỏ thì mở bài đầu; chưa có bài thì không có gì', () => {
  expect(['#/dao-tao', trainingHash('B.1'), '#/dao-tao/MAT', '#/dao-tao/%'].map((h) => [isTrainingHash(h), trainingAt(items, h)?.code])).toEqual([[true, 'A'], [true, 'B.1'], [true, 'A'], [true, 'A']]);
  expect([isTrainingHash('#/dao-taox'), isTrainingHash('#/don-hang'), trainingAt([], '#/dao-tao')]).toEqual([false, false, null]);
  expect(videoUrl('a/b')).toBe('https://www.youtube.com/embed/a%2Fb');
});
