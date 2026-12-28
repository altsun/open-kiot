// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:58 AM Johnny Chu - Chu Hoàng Anh] L4-SOAN-DAO-TAO — bản nháp bài đào tạo: dọn dòng trống, chỉ đúng chỗ thiếu, đổi thứ tự.
import { expect, it } from 'vitest';
import { draftIssue, isEditHash, move, newDraft, newLesson, tidy, type Draft, type DraftLesson } from '../src/model/training-edit';

const du = (v: Partial<Draft> = {}, l: Partial<DraftLesson> = {}): Draft => tidy({ ...newDraft(10), code: ' BAN ', title: ' Bán hàng ', tabs: [{ title: 'Mở đầu', lessons: [{ ...newLesson(), title: 'Chào', ...l }] }], ...v });
it('dọn trước khi gửi: cắt khoảng trắng, bỏ câu hỏi và tài liệu để trống, giữ dòng còn thiếu để báo', () => {
  const d = du({}, { faqs: [{ question: ' ', answer: '' }, { question: 'Hỏi ', answer: '' }], resources: [{ title: '', type: ' ', url: '' }, { title: 'Sổ', type: '', url: '' }] });
  expect([d.code, d.title, d.tabs[0]!.lessons[0]!.faqs, d.tabs[0]!.lessons[0]!.resources]).toEqual(['BAN', 'Bán hàng', [{ question: 'Hỏi', answer: '' }], [{ title: 'Sổ', type: '', url: '' }]]);
});
it('chỉ đúng chỗ thiếu đầu tiên; đủ thì gửi được, video và tài liệu không bắt buộc', () => {
  const o = { title: 'Mở đầu', lessons: [] };
  expect([du(), du({}, { youtube_url: 'https://www.youtube.com/watch?v=abcDEF12345' }), du({ tabs: [o] })].map(draftIssue)).toEqual([null, null, null]);
  expect([du({ code: 'mã' }), du({ title: '' }), du({ sort_order: NaN }), du({ tabs: [] }), du({ tabs: [o, { title: '', lessons: [] }] }), du({}, { title: '' }), du({}, { youtube_url: 'https://vi-du.test' }), du({}, { faqs: [{ question: '', answer: 'x' }] }),
    du({}, { resources: [{ title: 'x', type: '', url: 'javascript:alert(1)' }] })].map((d) => { const i = draftIssue(d)!; return [i.key, i.tab, i.lesson]; })).toEqual([['sd_bad_code', undefined, undefined], ['sd_bad_title', undefined, undefined], ['sd_bad_order', undefined, undefined], ['sd_no_tab', undefined, undefined],
    ['sd_bad_tab', 2, undefined], ['sd_bad_lesson', 1, 1], ['sd_bad_video', 1, 1], ['sd_bad_faq', 1, 1], ['sd_bad_doc', 1, 1]]);
});
it('đưa lên một chỗ, ở đầu thì giữ nguyên; địa chỉ soạn bài', () => {
  expect([move(['a', 'b', 'c'], 2, -1), move(['a', 'b'], 0, -1)]).toEqual([['a', 'c', 'b'], ['a', 'b']]);
  expect(['#/dao-tao?soan=1', '#/dao-tao', '#/dao-tao/soan'].map(isEditHash)).toEqual([true, false, false]);
});
