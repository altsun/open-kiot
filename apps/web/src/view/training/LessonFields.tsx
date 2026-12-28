// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:56 AM Johnny Chu - Chu Hoàng Anh] L4-SOAN-DAO-TAO — VIEW ô nhập của một bài học: tên, video, mô tả, câu hỏi, tài liệu.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { DraftLesson } from '../../model/training-edit';

const put = <T,>(xs: readonly T[], i: number, x: Partial<T>): T[] => xs.map((y, n) => (n === i ? { ...y, ...x } : y));
const drop = <T,>(xs: readonly T[], i: number): T[] => xs.filter((_, n) => n !== i);

export function LessonFields({ l, set, t }: { l: DraftLesson; set: (x: Partial<DraftLesson>) => void; t: ShellT }) {
  return (
    <>
      <label>{t('sd_lesson_title')}<input value={l.title} maxLength={300} onChange={(e) => set({ title: e.target.value })} /></label>
      <label>{t('sd_video')}<input value={l.youtube_url} maxLength={500} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => set({ youtube_url: e.target.value })} /></label>
      <label>{t('sd_text')}<textarea rows={3} value={l.description} maxLength={10000} onChange={(e) => set({ description: e.target.value })} /></label>
      {l.faqs.map((q, i) => (
        <div key={i} className="dt-row" role="group" aria-label={t('sd_faq', { n: i + 1 })}>
          <label>{t('sd_question')}<input value={q.question} maxLength={500} onChange={(e) => set({ faqs: put(l.faqs, i, { question: e.target.value }) })} /></label>
          <label>{t('sd_answer')}<textarea rows={2} value={q.answer} maxLength={5000} onChange={(e) => set({ faqs: put(l.faqs, i, { answer: e.target.value }) })} /></label>
          <Btn onClick={() => set({ faqs: drop(l.faqs, i) })}>{t('sd_drop_faq')}</Btn>
        </div>
      ))}
      {l.resources.map((r, i) => (
        <div key={i} className="dt-row" role="group" aria-label={t('sd_doc', { n: i + 1 })}>
          <label>{t('sd_doc_title')}<input value={r.title} maxLength={300} onChange={(e) => set({ resources: put(l.resources, i, { title: e.target.value }) })} /></label>
          <label>{t('sd_doc_type')}<input value={r.type} maxLength={50} placeholder="PDF" onChange={(e) => set({ resources: put(l.resources, i, { type: e.target.value }) })} /></label>
          <label>{t('sd_doc_url')}<input value={r.url} maxLength={2000} placeholder="https://" onChange={(e) => set({ resources: put(l.resources, i, { url: e.target.value }) })} /></label>
          <Btn onClick={() => set({ resources: drop(l.resources, i) })}>{t('sd_drop_doc')}</Btn>
        </div>
      ))}
      <p><Btn disabled={l.faqs.length >= 50} onClick={() => set({ faqs: [...l.faqs, { question: '', answer: '' }] })}>{t('sd_add_faq')}</Btn> <Btn disabled={l.resources.length >= 50} onClick={() => set({ resources: [...l.resources, { title: '', type: '', url: '' }] })}>{t('sd_add_doc')}</Btn></p>
    </>
  );
}
