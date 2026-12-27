// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:14 PM Johnny Chu - Chu Hoàng Anh] P4-3CK — phiếu chuyển kho → chứng từ `transfer` từng đầu, như KHO01 của Kế toán (open-ketoan@e387cf7f4:apps/api/src/phan-he/kho/phieu-chuyen-kho.ts:396-440):
//   đầu xuất một chứng từ (docKey = mã phiếu), mỗi lần nhận một chứng từ (mã phiếu + ":nhan:n"). Bỏ nhận, từ chối, huỷ ⇒ huỷ đúng chứng từ đó. Chỉ có lượng, giá trị 0: Kế toán tính giá vốn.
//   Biên bản chênh lệch: hàng chưa rời hoặc đã về kho gửi ⇒ bản kế tiếp của đầu xuất với lượng còn lại (như postOutTheoBienBan). Hàng mất hẳn ⇒ Kế toán đòi mục đích xuất, Kiot không có ⇒ chặn, chờ người lập ở Kế toán.
import { sql } from 'kysely';
import { SCALE, backToSender, fromScaled, toScaled, type SettleCause } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { enqueueVersion } from './ban-ke-tiep.js';
import { header, parse } from './chung-tu.js';
import { withdraw } from './huy.js';
import { LedgerBlockedError } from './loi.js';
import type { DocumentRequest, LoadedDocument } from './nap-chung-tu.js';
import { exactNumber } from './so.js';

/** Phần dùng tới của bản phiếu ở document_versions (chuyen-kho/nap.ts › viewPhieu). */
export interface StockTransferSnapshot {
  transfer_ref: string; transfer_no: string; version: number; doc_date: string; from_branch: string | null; from_kho: string; to_branch: string | null; to_kho: string; note: string;
  lines: { line_key: string; sku: string; name: string; unit: string; qty_base: string }[];
  receipts: { n: number; kind: 'receipt' | 'settlement'; note: string; received_at: string; cancelled: boolean; lines: { line_key: string; qty: string; cause: SettleCause | '' }[] }[];
}
const REF = /^(kiot\.transfer:[0-9A-Z]{26})(?::(nhan|bb):(\d+))?$/;
const goesBack = (l: { cause: SettleCause | '' }) => l.cause !== '' && backToSender(l.cause);
const vnDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));

export async function loadSnapshot(tx: Tx, tenantId: string, ref: string, version: number): Promise<StockTransferSnapshot> {
  const r = (await sql<{ snapshot: StockTransferSnapshot }>`SELECT snapshot FROM document_versions WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${ref} AND version = ${version}`.execute(tx)).rows[0];
  if (!r) throw new LedgerBlockedError('MAP_SCHEMA', `Không có bản ${version} của phiếu ${ref}`, 'docKey');
  return r.snapshot;
}

/** `n` = lần nhận; bỏ trống = đầu xuất. */
export function toStockTransferDocument(p: StockTransferSnapshot, version: number, n?: number): LoadedDocument {
  const receipt = n === undefined ? undefined : p.receipts.find((r) => r.n === n && r.kind === 'receipt');
  if (n !== undefined && !receipt) throw new LedgerBlockedError('MAP_SCHEMA', `Phiếu ${p.transfer_no} không có lần nhận ${n}`, 'docKey');
  const back = p.receipts.filter((r) => !r.cancelled).flatMap((r) => r.lines.filter(goesBack));
  const less = (key: string, q: string) => back.filter((b) => b.line_key === key).reduce((t, b) => t - toScaled(b.qty, SCALE.qty), toScaled(q, SCALE.qty));
  const qtys = receipt ? receipt.lines.map((l) => ({ key: l.line_key, qty: toScaled(l.qty, SCALE.qty) })) : p.lines.map((l) => ({ key: l.line_key, qty: less(l.line_key, l.qty_base) }));
  const warehouseCode = receipt ? p.to_kho : p.from_kho;
  const lines = qtys.filter((q) => q.qty > 0n).map((q, i) => {
    const l = p.lines.find((x) => x.line_key === q.key)!;
    return { lineKey: l.line_key, sku: l.sku, name: l.name, unit: l.unit, qty: exactNumber(fromScaled(q.qty, SCALE.qty), `lines[${i}].qty`, SCALE.qty), amount: 0, warehouseCode };
  });
  const [mine, other] = receipt ? [p.to_branch, p.from_branch] : [p.from_branch, p.to_branch];
  const doc = parse({ docType: 'transfer', leg: receipt ? 'in' : 'out',
    ...header({ docRef: receipt ? `${p.transfer_ref}:nhan:${n}` : p.transfer_ref, docNo: p.transfer_no, businessDate: receipt ? vnDate(receipt.received_at) : p.doc_date, version, sourceVersion: p.version, branchCode: mine ?? '' }, 'kiot.transfer'),
    ...(other ? { [receipt ? 'fromBranchCode' : 'toBranchCode']: other } : {}),
    description: receipt?.note || p.note || (receipt ? `Nhận chuyển kho ${p.transfer_no} ← ${p.from_branch ?? p.from_kho}` : `Xuất chuyển kho ${p.transfer_no} → ${p.to_branch ?? p.to_kho}`),
    lines, totals: { total: 0 } });
  return { doc, openAmount: '0', scope: { warehouses: [{ branch: p.from_branch, kho: p.from_kho }, { branch: p.to_branch, kho: p.to_kho }] } };
}

export async function loadStockTransfer(tx: Tx, tenantId: string, r: DocumentRequest): Promise<LoadedDocument> {
  const m = REF.exec(r.docRef);
  if (!m) throw new LedgerBlockedError('MAP_SCHEMA', `Mã phiếu chuyển kho lạ ${r.docRef}`, 'docKey');
  const p = await loadSnapshot(tx, tenantId, m[1]!, r.sourceVersion);
  if (m[2] === 'bb') throw new LedgerBlockedError('MAP_LOSS_PURPOSE', `Biên bản ${m[3]} của phiếu ${p.transfer_no} có hàng mất: Kế toán cần mục đích xuất, lập biên bản ở Kế toán`, 'purposeCode');
  return toStockTransferDocument(p, r.version, m[2] ? Number(m[3]) : undefined);
}

interface TransferEvent { id: string; type: string; subject: string; data: { transfer_ref: string; transfer_no: string; version: number; doc_date: string; ledger?: string; receipt?: number; reason?: string } }

/** Các bước của một phiếu phải vào hàng đợi đúng thứ tự: bỏ nhận tới trước lần nhận thì lần nhận sẽ bị gửi nhầm. Còn bước trước chưa xử lý ⇒ ném, outbox giao lại sau. */
async function inOrder(tx: Tx, tenantId: string, e: TransferEvent): Promise<void> {
  const r = await sql`SELECT 1 FROM event_deliveries d JOIN event_outbox o ON o.id = d.event_id
    WHERE d.consumer = 'kiot.accounting-queue' AND d.status IN ('pending', 'dead') AND o.tenant_id = ${tenantId}::bigint AND o.subject = ${e.subject}
      AND o.seq < (SELECT seq FROM event_outbox WHERE id = ${e.id}::uuid) LIMIT 1`.execute(tx);
  if (r.rows.length) throw new Error(`Phiếu ${e.subject}: còn bước trước chưa vào hàng đợi — chờ lượt sau`);
}

export async function onStockTransfer(tx: Tx, t: string, e: TransferEvent, connected: boolean): Promise<void> {
  await inOrder(tx, t, e);
  const d = e.data, ref = d.transfer_ref, step = e.type.slice('kiot.transfer.'.length);
  const out = (await sql<{ ledger: 'post' | 'hold' }>`SELECT ledger FROM kiot_accounting_delivery WHERE tenant_id = ${t}::bigint AND doc_ref = ${ref} ORDER BY version DESC LIMIT 1`.execute(tx)).rows[0];
  const add = (docRef: string, businessDate: string, dependsOn: string[] = []) => enqueueVersion(tx, t, { docRef, docNo: d.transfer_no, docType: 'transfer', sourceVersion: d.version, businessDate, dependsOn,
    ...(d.ledger === 'post' && (docRef === ref || out?.ledger === 'post') ? { ledger: 'post' } : { ledger: 'hold', code: d.ledger === 'post' ? 'ORIGINAL_ON_HOLD' : 'CUTOVER_NO_POST' }) });
  if (step === 'shipped') { if (connected) await add(ref, d.doc_date); return; } // phiếu đã vào hàng đợi thì các bước sau vẫn theo, kể cả khi đang ngắt
  if (!out) return; // đầu xuất không vào hàng đợi (xuất trước khi nối Kế toán): cả phiếu theo dõi ngoài Kế toán
  if (step === 'rejected' || step === 'cancelled') {
    const { rows } = await sql<{ doc_ref: string }>`SELECT DISTINCT doc_ref FROM kiot_accounting_delivery WHERE tenant_id = ${t}::bigint AND (doc_ref = ${ref} OR starts_with(doc_ref, ${ref + ':'})) ORDER BY doc_ref DESC`.execute(tx);
    for (const r of rows) await withdraw(tx, t, r.doc_ref, d.reason || (step === 'rejected' ? 'Bên nhận từ chối phiếu chuyển kho' : 'Huỷ phiếu chuyển kho'));
    return;
  }
  const n = d.receipt!, p = await loadSnapshot(tx, t, ref, d.version), at = p.receipts.find((r) => r.n === n)!;
  if (at.kind === 'receipt') {
    if (step === 'received') await add(`${ref}:nhan:${n}`, vnDate(at.received_at), [ref]);
    else await withdraw(tx, t, `${ref}:nhan:${n}`, `Bỏ lần nhận ${n} của phiếu ${d.transfer_no}`);
    return;
  }
  // biên bản chênh lệch: lập hoặc bỏ đều làm lượng xuất đổi khi có hàng về kho gửi
  if (at.lines.some(goesBack)) await add(ref, d.doc_date);
  if (at.lines.every(goesBack)) return;
  if (step === 'settled') await add(`${ref}:bb:${n}`, vnDate(at.received_at), [ref]);
  else await withdraw(tx, t, `${ref}:bb:${n}`, `Bỏ biên bản ${n} của phiếu ${d.transfer_no}`);
}
