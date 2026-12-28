// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:48 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — nạp phiếu chuyển kho và hai đầu kho. Chi nhánh của kho đọc từ quầy ở máy chủ, không tin người gọi:
//   kho gắn một chi nhánh ⇒ chi nhánh đó; nhiều chi nhánh dùng chung ⇒ phải chọn; không quầy nào (kho tổng) ⇒ null, chỉ người không bị giới hạn chi nhánh dùng được.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { capabilitiesOf, fromScaled, backToSender, pendingQty, SCALE, toScaled, transferLabel, type QtyLine, type SettleCause, type TransferStatus } from '@open-kiot/retail-kernel';
import { cutoverAt } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';
import { boLoTrong, type LoDong } from '../ton-kho/lo-dong.js';

export const qty = (s: string) => fromScaled(toScaled(s, SCALE.qty), SCALE.qty);
export const sumQty = (xs: readonly string[]) => fromScaled(xs.reduce((a, x) => a + toScaled(x, SCALE.qty), 0n), SCALE.qty);
export interface Dau { branch: string | null; kho: string }

export async function loadDau(tx: Tx, t: string, kho: string, branch: string | undefined, what: string): Promise<Dau> {
  const { rows } = await sql<{ cn: string }>`SELECT DISTINCT chi_nhanh AS cn FROM kiot_quay WHERE tenant_id = ${t}::bigint AND kho = ${kho}
    UNION SELECT chi_nhanh FROM kiot_kho_qua WHERE tenant_id = ${t}::bigint AND kho = ${kho} ORDER BY 1`.execute(tx);
  if (rows.length) {
    if (branch !== undefined && !rows.some((r) => r.cn === branch)) throw Errors.validation(`${what} ${kho} không thuộc chi nhánh ${branch}`, { code: 'KHO_BRANCH_MISMATCH', kho });
    if (branch === undefined && rows.length > 1) throw Errors.validation(`${what} ${kho} dùng chung nhiều chi nhánh: chọn chi nhánh`, { code: 'BRANCH_REQUIRED', branches: rows.map((r) => r.cn) });
    return { branch: branch ?? rows[0]!.cn, kho };
  }
  const has = await sql<{ x: number }>`SELECT 1 AS x FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND kho = ${kho} LIMIT 1`.execute(tx);
  if (!has.rows.length) throw Errors.notFound(`${what.toLowerCase()} ${kho}`);
  return { branch: null, kho };
}

/** Kho tổng không có chi nhánh để so phạm vi ⇒ người bị giới hạn chi nhánh không được thao tác phía đó. */
export function assertSide(scope: readonly string[] | null, d: Dau): void {
  if (scope && (d.branch === null || (d.branch !== '' && !scope.includes(d.branch)))) {
    throw Errors.forbidden(`Bạn không làm việc ở ${d.branch === null ? `kho ${d.kho}` : `chi nhánh ${d.branch}`} (BRANCH_OUT_OF_SCOPE)`);
  }
}

/** Một người ghi (ADR-0010) ở từng đầu; trả hold khi có đầu nào còn phải giữ chứng từ. */
export async function khoLedger(tx: Tx, t: string, dau: readonly Dau[]): Promise<'post' | 'hold'> {
  let post = true;
  for (const d of dau) {
    const q = d.branch === null ? [] : (await sql<{ id: string }>`SELECT id::text FROM kiot_quay WHERE tenant_id = ${t}::bigint AND (kho = ${d.kho} OR chi_nhanh IN (SELECT g.chi_nhanh FROM kiot_kho_qua g WHERE g.tenant_id = ${t}::bigint AND g.kho = ${d.kho})) AND chi_nhanh = ${d.branch} AND archived_at IS NULL`.execute(tx)).rows;
    const caps = [];
    for (const id of q.length ? q.map((r) => r.id) : [null]) caps.push(capabilitiesOf((await cutoverAt(tx as never, t, id)).state));
    if (!caps.every((c) => c.sell)) throw Errors.conflict(`Tồn kho ${d.kho} đang do Open POS ghi hoặc đang tạm dừng: Kiot chưa được ghi`, { code: 'CUTOVER_NO_SELL', kho: d.kho });
    post &&= caps.every((c) => c.post);
  }
  return post ? 'post' : 'hold';
}

export interface Dong extends LoDong { line_key: string; item_id: string; sku: string; name: string; unit: string; qty_base: string; note: string }
export interface LanNhan { n: number; line_key: string; qty_base: string; note: string; received_by: string; received_at: Date; cancelled_at: Date | null; /** rỗng = lần nhận; có = dòng biên bản chênh lệch */ cause: SettleCause | '' }
export interface PhieuTra { transfer_ref: string; transfer_no: string; status: TransferStatus; lines: QtyLine[] }
export interface Phieu {
  id: string; transfer_ref: string; transfer_no: string; version: number; doc_date: string; from_branch: string | null; from_kho: string; to_branch: string | null; to_kho: string;
  status: TransferStatus; note: string; close_reason: string; created_by: string; edited_by: string; shipped_by: string | null; return_of: string | null; /** đợt xuất thứ mấy */ dot: number; lines: Dong[]; receipts: LanNhan[]; returns: PhieuTra[];
}
export const dauGui = (p: Phieu): Dau => ({ branch: p.from_branch, kho: p.from_kho });
export const dauNhan = (p: Phieu): Dau => ({ branch: p.to_branch, kho: p.to_kho });
export const cungChiNhanh = (a: Dau, b: Dau) => a.branch !== null && a.branch === b.branch;

/** Mở xem: chỉ cần làm việc ở một trong hai phía; bên nhận chưa thấy phiếu nháp. Trả phía đang xem. */
export function phiaXem(p: Phieu, scope: readonly string[] | null): 'in' | 'out' {
  const lam = (b: string | null) => scope === null || (b !== null && (b === '' || scope.includes(b))), nhan = p.status !== 'draft' && !lam(p.from_branch) && lam(p.to_branch);
  assertSide(scope, nhan ? dauNhan(p) : dauGui(p));
  return nhan ? 'in' : 'out';
}
export async function loadPhieu(tx: Tx, t: string, ref: string, lock = false): Promise<Phieu> {
  const h = (await sql<Omit<Phieu, 'lines' | 'receipts' | 'returns'>>`SELECT id::text, transfer_ref, transfer_no, version, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, from_branch, from_kho, to_branch, to_kho,
      status, note, close_reason, created_by, edited_by, shipped_by, return_of, dot FROM kiot_chuyen_kho WHERE tenant_id = ${t}::bigint AND transfer_ref = ${ref} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!h) throw Errors.notFound(`phiếu chuyển kho ${ref}`);
  const lines = await sql<Dong>`SELECT line_key, item_id, sku, name, unit, qty_base::text, note, lot_no, to_char(exp_date, 'YYYY-MM-DD') AS exp_date FROM kiot_chuyen_kho_dong WHERE tenant_id = ${t}::bigint AND transfer_id = ${h.id}::bigint ORDER BY pos`.execute(tx);
  const nhan = await sql<LanNhan>`SELECT n, line_key, qty_base::text, note, received_by, received_at, cancelled_at, cause FROM kiot_chuyen_kho_nhan
    WHERE tenant_id = ${t}::bigint AND transfer_id = ${h.id}::bigint ORDER BY n, line_key`.execute(tx);
  // phiếu trả còn hiệu lực hay không đều nạp; khoá theo phiếu gốc để không ai duyệt xuất phiếu trả giữa lúc bỏ nhận phiếu gốc
  const tra = await sql<Omit<PhieuTra, 'lines'> & { id: string }>`SELECT id::text, transfer_ref, transfer_no, status FROM kiot_chuyen_kho WHERE tenant_id = ${t}::bigint AND return_of = ${ref} ORDER BY id ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx);
  const traDong = tra.rows.length ? (await sql<{ id: string; k: string; q: string }>`SELECT transfer_id::text AS id, line_key AS k, qty_base::text AS q FROM kiot_chuyen_kho_dong WHERE tenant_id = ${t}::bigint AND transfer_id = ANY(${tra.rows.map((r) => r.id)}::bigint[]) ORDER BY pos`.execute(tx)).rows : [];
  return { ...h, returns: tra.rows.map(({ id, ...r }) => ({ ...r, lines: traDong.filter((d) => d.id === id).map((d) => ({ lineKey: d.k, qty: qty(d.q) })) })), lines: lines.rows.map((l) => ({ ...boLoTrong(l), qty_base: qty(l.qty_base) })), receipts: nhan.rows.map((r) => ({ ...r, qty_base: qty(r.qty_base) })) };
}
export const dongQty = (p: Phieu): QtyLine[] => p.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty_base }));
const dongLan = (rs: readonly LanNhan[]): QtyLine[] => rs.filter((r) => !r.cancelled_at).map((r) => ({ lineKey: r.line_key, qty: r.qty_base }));
/** Đã xử lý = đã nhận + đã lập biên bản: phần không còn chờ. */
export const daNhan = (p: Phieu): QtyLine[] => dongLan(p.receipts);
export const thucNhan = (p: Phieu): QtyLine[] => dongLan(p.receipts.filter((r) => !r.cause));
export const veKhoGui = (p: Phieu): QtyLine[] => dongLan(p.receipts.filter((r) => r.cause && backToSender(r.cause)));
export const conTra = (r: PhieuTra) => r.status !== 'cancelled' && r.status !== 'rejected';
const cua = (ds: readonly QtyLine[], k: string) => sumQty(ds.filter((r) => r.lineKey === k).map((r) => r.qty));

/** Hình trả ra: từng dòng có số đã nhận, số còn chờ; các lần nhận gộp theo n. */
export function viewPhieu(p: Phieu, side: 'in' | 'out') {
  const pending = pendingQty(dongQty(p), daNhan(p)), closed = p.status === 'rejected' || p.status === 'cancelled' || p.status === 'draft';
  const nhan = thucNhan(p), bb = dongLan(p.receipts.filter((r) => r.cause)), tra = p.returns.filter(conTra).flatMap((r) => r.lines);
  const lines = p.lines.map((l) => ({ ...l, received: cua(nhan, l.line_key), settled: cua(bb, l.line_key), returned: cua(tra, l.line_key), pending: closed ? '0' : pending.get(l.line_key)! }));
  const ns = [...new Set(p.receipts.map((r) => r.n))];
  const { id: _i, receipts: _r, lines: _l, returns, ...head } = p;
  return {
    ...head, direction: side, status_label: transferLabel(p.status, side).label, tone: transferLabel(p.status, side).tone, lines,
    total_qty: sumQty(p.lines.map((l) => l.qty_base)), total_received: sumQty(lines.map((l) => l.received)), total_pending: sumQty(lines.map((l) => l.pending)),
    returns: returns.map((r) => ({ transfer_ref: r.transfer_ref, transfer_no: r.transfer_no, status: r.status, total_qty: sumQty(r.lines.map((l) => l.qty)) })),
    receipts: ns.map((n) => { const rs = p.receipts.filter((r) => r.n === n), a = rs[0]!; return { n, kind: a.cause ? 'settlement' as const : 'receipt' as const, note: a.note, received_by: a.received_by, received_at: a.received_at.toISOString(),
      cancelled: !!a.cancelled_at, lines: rs.map((r) => ({ line_key: r.line_key, qty: r.qty_base, cause: r.cause })) }; }),
  };
}
