// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — hợp đồng đăng ký tồn max: kiot.stock-max.suggest / list / get / create / update / cancel / context / approve / link.
import type { KeyedCall } from '../http';
import { at } from './api';
import { chunks } from './request-api';

export type MaxKind = 'existing' | 'new_item';
export type MaxStatus = 'draft' | 'submitted' | 'approved' | 'cancelled';
export interface Suggest { item_id: string; sku: string; name: string; unit: string; current_max: string | null; avg_per_day: string; window_days: number; suggested_max: string }
export interface MaxRow { doc_ref: string; doc_no: string; kind: MaxKind; chi_nhanh: string; status: MaxStatus; status_label: string; title: string; note: string; line_count: number; unlinked: number; created_by_name: string; created_at: string; updated_at: string; approved_by_name: string | null; approved_at: string | null }
export interface MaxPage { total: number; page: number; pages: number; items: MaxRow[] }
export interface MaxCell { chi_nhanh: string; proposed_max: string; final_max: string | null; applied: boolean }
export interface MaxLine { line_key: string; item_id: string | null; sku: string; name: string; unit: string; pack: string | null; ncc_sku: string; note: string; current_max: string | null; avg_per_day: string | null; suggested_max: string | null; cells: MaxCell[] }
export interface MaxDoc { doc_ref: string; doc_no: string; version: number; kind: MaxKind; chi_nhanh: string; status: MaxStatus; status_label: string; title: string; note: string; review_note: string; created_by_name: string; created_at: string; updated_at: string; approved_by_name: string | null; approved_at: string | null; pending_apply: number; mine: boolean; lines: MaxLine[] }
export interface MaxQuery { kind: MaxKind; status: '' | MaxStatus; q: string; page: number }
export interface BodyLine { line_key: string; item_id?: string; name?: string; unit?: string; ncc_sku?: string; pack?: string; max: string; note: string; cells?: { chi_nhanh: string; max: string }[] }
export interface FinalCell { line_key: string; chi_nhanh: string; max: string }
export interface MaxBody { title: string; note: string; submit: boolean; lines: BodyLine[] }

const READ = { timeoutMs: 20_000 };
export function maxApi(call: KeyedCall) {
  const suggest = (b: string | null, p: object): Promise<Suggest[]> => call('kiot.stock-max.suggest', { ...at(b), ...p }, READ).then((r: { rows: Suggest[] }) => r.rows);
  const list = (b: string | null, { status, q, ...p }: MaxQuery): Promise<MaxPage> => call('kiot.stock-max.list', { ...at(b), ...p, ...(status ? { status } : {}), ...(q.trim() ? { q: q.trim() } : {}) }, READ);
  return {
    /** Mã của chi nhánh có định mức, có bán hoặc còn tồn. */
    suggest: (b: string | null) => suggest(b, {}),
    find: (b: string | null, q: string) => suggest(b, { q }),
    async byCodes(b: string | null, codes: readonly string[]): Promise<Suggest[]> { const out: Suggest[] = []; for (const c of chunks(codes)) out.push(...(await suggest(b, { codes: c }))); return out; },
    list,
    /** Mọi trang của bộ lọc đang xem, cho tệp Excel. */
    async all(b: string | null, q: MaxQuery): Promise<MaxRow[]> { const out: MaxRow[] = []; for (let page = 1, pages = 1; page <= pages; page++) { const r = await list(b, { ...q, page }); pages = r.pages; out.push(...r.items); } return out; },
    get: (doc_ref: string): Promise<MaxDoc> => call('kiot.stock-max.get', { doc_ref }, READ),
    create: (b: string | null, kind: MaxKind, body: MaxBody, key: string): Promise<MaxDoc> => call('kiot.stock-max.create', { ...at(b), kind, ...body }, { key, ...READ }),
    update: (doc_ref: string, version: number, body: MaxBody, key: string): Promise<MaxDoc> => call('kiot.stock-max.update', { ...body, doc_ref, version }, { key, ...READ }),
    cancel: (doc_ref: string, key: string, reason = ''): Promise<MaxDoc> => call('kiot.stock-max.cancel', { doc_ref, ...(reason ? { reason } : {}) }, { key, ...READ }),
    canApprove: (): Promise<boolean> => call('kiot.stock-max.context', {}, READ).then((r: { can_approve: boolean }) => r.can_approve),
    approve: (doc_ref: string, version: number, review_note: string, cells: readonly FinalCell[], key: string): Promise<MaxDoc> => call('kiot.stock-max.approve', { doc_ref, version, review_note, cells }, { key, ...READ }),
    link: (doc_ref: string, line_key: string, item_id: string, key: string): Promise<MaxDoc> => call('kiot.stock-max.link', { doc_ref, line_key, item_id }, { key, ...READ }),
  };
}
export type MaxApi = ReturnType<typeof maxApi>;
