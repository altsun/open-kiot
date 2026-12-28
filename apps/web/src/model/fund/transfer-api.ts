// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — hợp đồng phiếu chuyển tiền / nộp ngân hàng: kiot.quy.chuyen-tien.list / form / lap / sua.
import type { KeyedCall } from '../http';

export interface CodeName { code: string; name: string }
export interface Transfer {
  transfer_ref: string; transfer_no: string; version: number; from_code: string; to_code: string; from_bank: string; to_bank: string; amount: string; transfer_date: string;
  shift: string; reason_code: string; recv_reason_code: string; description: string; confirmed_by: string | null; confirmed_at: string | null; created_by: string;
  from_label: string; to_label: string; from_bank_label: string; to_bank_label: string; status: 'pending' | 'confirmed'; status_label: string; can_edit: boolean; /** Quầy có két bị rút (L3-CA-CHUYEN-TIEN). */ quay: string;
}
export interface TransferList { chi_nhanh: string; catalog_ready: boolean; total: number; rows: Transfer[] }
export interface Till { code: string; name: string; branch: string; open: boolean }
export interface TransferForm {
  tills: Till[];
  branches: CodeName[]; banks: CodeName[]; reasons_payment: CodeName[]; reasons_receipt: CodeName[]; shifts: string[]; catalog_ready: boolean;
  defaults: { from_code: string; shift: string; date: string; reason_code: string; recv_reason_code: string; description: string };
  editing: Transfer | null;
}
export interface TransferBody { from_code: string; to_code: string; from_bank: string; to_bank: string; amount: string; shift: string; reason_code: string; recv_reason_code: string; description: string; quay?: string }

const READ = { timeoutMs: 15_000 };
const at = (branch: string | null) => (branch === null ? {} : { chi_nhanh: branch });

export const transferApi = (call: KeyedCall) => ({
  list: (branch: string | null): Promise<TransferList> => call('kiot.quy.chuyen-tien.list', at(branch), READ),
  form: (branch: string | null, ref: string | null): Promise<TransferForm> => call('kiot.quy.chuyen-tien.form', { ...at(branch), ...(ref ? { transfer_ref: ref } : {}) }, READ),
  /** Có phiếu đang sửa ⇒ sửa đúng bản đã xem; không ⇒ lập phiếu mới. */
  save: (body: TransferBody, editing: Pick<Transfer, 'transfer_ref' | 'version'> | null, key: string): Promise<Transfer> =>
    editing ? call('kiot.quy.chuyen-tien.sua', { ...body, transfer_ref: editing.transfer_ref, version: editing.version }, { key, timeoutMs: 20_000 })
      : call('kiot.quy.chuyen-tien.lap', { ...body }, { key, timeoutMs: 20_000 }),
});
export type TransferApi = ReturnType<typeof transferApi>;
