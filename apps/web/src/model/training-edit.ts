// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:56 AM Johnny Chu - Chu Hoàng Anh] L4-SOAN-DAO-TAO — MODEL soạn bài đào tạo: bản nháp, chỗ còn thiếu, bỏ dòng trống trước khi gửi. Khuôn theo kiot.training.save; máy chủ kiểm lại.
import type { KeyedCall } from './http';
import type { Lesson } from './training';

export interface DraftLesson extends Pick<Lesson, 'title' | 'description' | 'faqs' | 'resources'> { youtube_url: string }
export interface DraftTab { title: string; lessons: DraftLesson[] }
export interface Draft { code: string; title: string; type: string; sort_order: number; active: boolean; tabs: DraftTab[] }
export interface SavedDraft extends Draft { version: string }
export type DraftBody = Draft & { /** Rỗng = bài mới. */ based_on: string };

export const EDIT_HASH = '#/dao-tao?soan=1';
export const isEditHash = (hash: string): boolean => new URLSearchParams(hash.split('?')[1] ?? '').has('soan');
export const trainingEditApi = (call: KeyedCall) => ({
  list: (): Promise<{ items: SavedDraft[] }> => call('kiot.training.drafts', {}, { timeoutMs: 15_000 }),
  save: (b: DraftBody, key: string): Promise<{ code: string; created: boolean }> => call('kiot.training.save', { ...b }, { key, timeoutMs: 20_000 }),
});

export const newLesson = (): DraftLesson => ({ title: '', youtube_url: '', description: '', faqs: [], resources: [] });
export const newTab = (): DraftTab => ({ title: '', lessons: [newLesson()] });
export const newDraft = (sort_order: number): Draft => ({ code: '', title: '', type: '', sort_order, active: true, tabs: [newTab()] });
export const move = <T>(xs: readonly T[], i: number, by: -1 | 1): T[] => { const r = [...xs], j = i + by; if (r[i] === undefined || r[j] === undefined) return r; [r[i], r[j]] = [r[j]!, r[i]!]; return r; };

const s = (x: string) => x.trim();
/** Cắt khoảng trắng, bỏ câu hỏi và tài liệu để trống cả dòng. */
export const tidy = (d: Draft): Draft => ({ ...d, code: s(d.code), title: s(d.title), type: s(d.type), tabs: d.tabs.map((t) => ({ title: s(t.title), lessons: t.lessons.map((l) => ({ title: s(l.title), youtube_url: s(l.youtube_url), description: s(l.description),
  faqs: l.faqs.map((q) => ({ question: s(q.question), answer: s(q.answer) })).filter((q) => q.question || q.answer), resources: l.resources.map((r) => ({ title: s(r.title), type: s(r.type), url: s(r.url) })).filter((r) => r.title || r.url || r.type) })) })) });

const isVideo = (u: string) => { const id = (/[?&]v=([^&#]+)/.exec(u) ?? /youtu\.be\/([^?#]+)/.exec(u))?.[1] ?? ''; return /^[A-Za-z0-9_-]{6,20}$/.test(id); };
const isLink = (u: string) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
export interface DraftIssue { key: string; tab?: number; lesson?: number }
/** Chỗ thiếu đầu tiên của bản đã dọn; null = gửi được. */
export function draftIssue(d: Draft): DraftIssue | null {
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(d.code)) return { key: 'sd_bad_code' };
  if (!d.title) return { key: 'sd_bad_title' };
  if (!Number.isInteger(d.sort_order) || d.sort_order < 0 || d.sort_order > 100_000) return { key: 'sd_bad_order' };
  if (d.tabs.length === 0) return { key: 'sd_no_tab' };
  for (const [i, t] of d.tabs.entries()) {
    if (!t.title) return { key: 'sd_bad_tab', tab: i + 1 };
    for (const [n, l] of t.lessons.entries()) {
      const at = { tab: i + 1, lesson: n + 1 };
      if (!l.title) return { key: 'sd_bad_lesson', ...at };
      if (l.youtube_url && !isVideo(l.youtube_url)) return { key: 'sd_bad_video', ...at };
      if (l.faqs.some((q) => !q.question)) return { key: 'sd_bad_faq', ...at };
      if (l.resources.some((r) => !r.title || !isLink(r.url))) return { key: 'sd_bad_doc', ...at };
    }
  }
  return null;
}
