// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — MODEL của màn Đào tạo: hợp đồng kiot.training.list, địa chỉ trang giữ bài đang xem. ADAPT open-pos@104b3075:react/src/features/backoffice/TrainingPage.tsx.
import type { KeyedCall } from './http';

export interface Lesson { title: string; youtube_id: string; description: string; faqs: { question: string; answer: string }[]; resources: { title: string; type: string; url: string }[] }
export interface Training { code: string; title: string; type: string; tabs: { title: string; lessons: Lesson[] }[] }
export const loadTraining = (call: KeyedCall): Promise<{ items: Training[] }> => call('kiot.training.list', {}, { timeoutMs: 15_000 });

export const TRAINING_HASH = '#/dao-tao';
export const isTrainingHash = (hash: string): boolean => /^#\/?dao-tao(\/|\?|$)/.test(hash);
export const trainingHash = (code: string): string => `${TRAINING_HASH}/${encodeURIComponent(code)}`;
/** Bài ở địa chỉ trang; không có hoặc bài đã bỏ thì bài đầu. */
export function trainingAt(items: readonly Training[], hash: string): Training | null {
  const m = /^#\/?dao-tao\/([^?]+)/.exec(hash);
  return items.find((x) => m !== null && encodeURIComponent(x.code) === m[1]) ?? items[0] ?? null;
}
export const videoUrl = (id: string): string => `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
