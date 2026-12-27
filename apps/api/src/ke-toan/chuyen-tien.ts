// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — phiếu chuyển tiền / nộp ngân hàng → chứng từ `cash_transfer`. Cùng nội dung máy bán đang gửi: open-pos@104b3075:react/src/features/quy/ketoanQuy.ts:171-187.
//   Trạng thái luôn là 'sent': bên nhận chỉ lên sổ khi người ở Kế toán xác nhận đã nhận tiền (open-ketoan cash.internal-transfer R01, R04).
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { header, parse, type MappedDocument } from './chung-tu.js';
import { LedgerBlockedError } from './loi.js';
import { exactNumber } from './so.js';

/** Bản phiếu đã lưu ở document_versions (quy/chuyen-tien.ts › phat). */
export interface CashTransferSnapshot {
  transfer_ref: string; transfer_no: string; version: number; transfer_date: string; from_code: string; to_code: string; from_method: string; to_method: string; from_bank: string; to_bank: string;
  amount: string; shift: string; reason_code: string; recv_reason_code: string; description: string;
}

export function toCashTransferDocument(p: CashTransferSnapshot, version: number): MappedDocument {
  const doc = parse({ docType: 'cash_transfer', ...header({ docRef: p.transfer_ref, docNo: p.transfer_no, businessDate: p.transfer_date, version, sourceVersion: p.version, branchCode: p.from_code }, 'kiot.cash-transfer'),
    toBranchCode: p.to_code, fromMethodCode: p.from_method, toMethodCode: p.to_method, ...(p.from_bank ? { fromBankCode: p.from_bank } : {}), ...(p.to_bank ? { toBankCode: p.to_bank } : {}),
    ...(p.reason_code ? { reasonCode: p.reason_code } : {}), ...(p.recv_reason_code ? { toReasonCode: p.recv_reason_code } : {}),
    description: [p.description.trim(), p.shift ? `(${p.shift})` : ''].filter(Boolean).join(' '), status: 'sent', totals: { total: exactNumber(p.amount, 'totals.total') } });
  return { doc, openAmount: '0' };
}

/** Đọc đúng bản được giao: phiếu sửa tiếp trong lúc chờ gửi không đổi nội dung của bản này. */
export async function loadCashTransfer(tx: Tx, tenantId: string, docRef: string, sourceVersion: number): Promise<CashTransferSnapshot> {
  const r = (await sql<{ snapshot: CashTransferSnapshot }>`SELECT snapshot FROM document_versions WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} AND version = ${sourceVersion}`.execute(tx)).rows[0];
  if (!r) throw new LedgerBlockedError('MAP_SCHEMA', `Không có bản ${sourceVersion} của phiếu ${docRef}`, 'docKey');
  return r.snapshot;
}
