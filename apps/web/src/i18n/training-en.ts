// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — English strings (same keys as training-vi.ts).
import type { trainingVi } from './training-vi';

export const trainingEn: Record<keyof typeof trainingVi, string> = {
  dao_title: 'Training',
  dao_list: 'Training courses',
  dao_failed: 'Could not load the training courses',
  dao_empty: 'No course yet. Ask your manager to add training content.',
  dao_topics: '{n} topics',
  dao_faqs: 'Frequently asked questions',
  dao_docs: 'Reference documents',
};
