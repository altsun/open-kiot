// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — MODEL thuần của phiếu chuyển tiền: ô gõ khớp danh mục, diễn giải tự điền, kiểm phiếu bằng luật của retail-kernel. Theo open-pos@104b3075:react/src/features/quy/quy.ts.
import { FundRuleError, checkCashTransfer, defaultTransferNote } from '@open-kiot/retail-kernel';
import type { CodeName, Till, TransferBody, TransferForm } from './transfer-api';

/** Bỏ dấu, viết hoa, cắt trắng. */
const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').trim().toUpperCase();
/** Nhãn trong danh sách gợi ý: "MÃ — TÊN". */
export const optionLabel = (x: CodeName): string => `${x.code} — ${x.name}`;
export const labelOf = (list: readonly CodeName[], code: string): string => { const x = list.find((i) => i.code === code); return x ? optionLabel(x) : code; };
/** Ô gõ khớp đúng mã, đúng tên hoặc đúng "MÃ — TÊN"; gõ dở thì chưa khớp. */
export function resolveOption(list: readonly CodeName[], typed: string): CodeName | null {
  const q = plain(typed);
  return q ? list.find((x) => [x.code, x.name, optionLabel(x)].some((v) => plain(v) === q)) ?? null : null;
}

// [2026-12-28 06:00 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — chi nhánh nhiều quầy thì tiền mặt rút ở két nào phải chọn; rút từ ngân hàng thì không có két
export function tillChoices(d: Pick<Draft, 'from' | 'fromBank'>, s: Pick<TransferForm, 'branches' | 'tills'>): Till[] {
  const from = resolveOption(s.branches, d.from)?.code, list = d.fromBank.trim() === '' ? s.tills.filter((x) => x.branch === from) : [];
  return list.length > 1 ? list : [];
}
const tillFor = (d: Pick<Draft, 'from' | 'fromBank' | 'till'>, s: Pick<TransferForm, 'branches' | 'tills'>) => tillChoices(d, s).find((x) => x.code === d.till)?.code;

export interface Draft { from: string; to: string; fromBank: string; toBank: string; amount: string | null; shift: string; reason: string; recvReason: string; note: string; /** Quầy có két bị rút; chỉ dùng khi chi nhánh gửi có nhiều quầy. */ till: string; /** Người dùng đã tự gõ diễn giải. */ noteTyped: boolean }
/** Phiếu mới theo mặc định của máy chủ; phiếu sửa giữ nguyên những gì đã lưu. */
export function startDraft(s: TransferForm, counter = ''): Draft {
  const e = s.editing?.can_edit ? s.editing : null, d = s.defaults;
  if (!e) return { from: labelOf(s.branches, d.from_code), to: '', fromBank: '', toBank: '', amount: null, shift: d.shift, reason: d.reason_code, recvReason: d.recv_reason_code, note: d.description, till: counter, noteTyped: false };
  return draftOf(e, s, counter);
}
/** Điền lại form từ nội dung đã lưu hoặc đã gửi mà chưa rõ kết quả. */
export function draftOf(e: TransferBody, s: Pick<TransferForm, 'branches' | 'banks'>, counter = ''): Draft {
  return { from: labelOf(s.branches, e.from_code), to: labelOf(s.branches, e.to_code), fromBank: labelOf(s.banks, e.from_bank), toBank: labelOf(s.banks, e.to_bank), amount: e.amount,
    shift: e.shift, reason: e.reason_code, recvReason: e.recv_reason_code, note: e.description, till: e.quay || counter, noteTyped: true };
}
/** Đổi chi nhánh gửi thì diễn giải đổi theo, tới khi người dùng tự gõ. */
export function withFrom(d: Draft, s: TransferForm, from: string): Draft {
  const b = resolveOption(s.branches, from);
  return { ...d, from, ...(d.noteTyped ? {} : { note: b ? defaultTransferNote(b, s.defaults.date) : '' }) };
}

export type TransferIssue = 'ct_need_from' | 'ct_need_to' | 'ct_same' | 'ct_need_amount' | 'ct_bad_bank' | 'ct_need_till';
const ISSUES: Record<string, TransferIssue> = { FROM_REQUIRED: 'ct_need_from', TO_REQUIRED: 'ct_need_to', SAME_BRANCH: 'ct_same', AMOUNT_INVALID: 'ct_need_amount' };
/** Kiểm rồi dựng dữ liệu gửi. Ngân hàng gõ mà không khớp danh mục thì báo: để trống mới là tiền mặt, không được lặng lẽ thành rút két. */
export function toBody(d: Draft, s: Pick<TransferForm, 'branches' | 'banks' | 'tills'>): { body: TransferBody } | { issue: TransferIssue } {
  const from = resolveOption(s.branches, d.from)?.code ?? '', to = resolveOption(s.branches, d.to)?.code ?? '';
  const bank = (typed: string) => (typed.trim() === '' ? '' : resolveOption(s.banks, typed)?.code ?? null);
  const from_bank = bank(d.fromBank), to_bank = bank(d.toBank);
  try {
    const amount = checkCashTransfer({ from, to, amount: d.amount ?? '' });
    if (from_bank === null || to_bank === null) return { issue: 'ct_bad_bank' };
    const quay = tillFor(d, s);
    if (!quay && tillChoices(d, s).length) return { issue: 'ct_need_till' };
    return { body: { from_code: from, to_code: to, from_bank, to_bank, amount, shift: d.shift, reason_code: d.reason, recv_reason_code: d.recvReason, description: d.note.trim(), ...(quay ? { quay } : {}) } };
  } catch (x) {
    if (!(x instanceof FundRuleError)) throw x;
    return { issue: ISSUES[x.code] ?? 'ct_need_amount' };
  }
}
