// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — ghi phiếu chuyển kho và chuyển động tồn trong cùng giao dịch của action. Mọi số lượng vào kiot_stock_move (chỉ thêm) + kiot_stock_balance đã có.
//   Khoá: dòng phiếu trước, rồi số dư theo (kho, mặt hàng) ⇒ hai người nhận cùng lúc nối đuôi, hai phiếu ngược chiều không khoá chéo.
//   Trừ tồn dùng takeStock của bán hàng ⇒ cùng chính sách tồn âm của cửa hàng.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { backToSender, pendingQty, roundKey, type QtyLine, type SettleCause } from '@open-kiot/retail-kernel';
import type { StockPolicy } from '../ban-hang/ghi.js';
import { takeStock } from '../ban-hang/ghi.js';
import type { Tx } from '../ban-hang/nap.js';
import { phanLo } from '../ton-kho/lo.js';
import { daNhan, dongQty, sumQty, veKhoGui, type Dau, type Dong, type Phieu } from './nap.js';

export interface Viec { tx: Tx; t: string; actor: string; policy: StockPolicy }
type Reason = 'transfer_out' | 'transfer_in' | 'transfer_return' | 'transfer_unreceive' | 'adjust' | 'adjust_out';
export interface Dich { key: string; item: string; qty: string }

const gop = (ds: readonly Dich[]) => {
  const m = new Map<string, string>();
  for (const d of ds) m.set(d.item, sumQty([m.get(d.item) ?? '0', d.qty]));
  return m;
};
const dich = (p: Phieu, qs: readonly QtyLine[], key: (lineKey: string) => string): Dich[] =>
  qs.map((q) => ({ key: key(q.lineKey), item: p.lines.find((l) => l.line_key === q.lineKey)!.item_id, qty: q.qty }));

/** Khoá trước mọi số dư sẽ đụng, theo thứ tự (kho, mặt hàng). */
export async function khoa(v: Viec, kho: readonly string[], items: readonly string[]) {
  const ks = [...new Set(kho)].sort(), is = [...new Set(items)].sort();
  await sql`INSERT INTO kiot_stock_balance (tenant_id, item_id, kho, qty_base) SELECT ${v.t}::bigint, i, k, 0 FROM unnest(${ks}::text[]) k CROSS JOIN unnest(${is}::text[]) i ORDER BY k, i
    ON CONFLICT DO NOTHING`.execute(v.tx);
  await sql`SELECT 1 FROM kiot_stock_balance WHERE tenant_id = ${v.t}::bigint AND kho = ANY(${ks}::text[]) AND item_id = ANY(${is}::text[]) ORDER BY kho, item_id FOR UPDATE`.execute(v.tx);
}
async function ghiMove(v: Viec, ref: string, kho: string, reason: Reason, ds: readonly Dich[], dau: '' | '-') {
  if (!ds.length) return;
  await sql`INSERT INTO kiot_stock_move (tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, created_by)
    SELECT ${v.t}::bigint, i, ${kho}, q, ${reason}, ${ref}, k, ${v.actor} FROM unnest(${ds.map((d) => d.item)}::text[], ${ds.map((d) => dau + d.qty)}::numeric[], ${ds.map((d) => d.key)}::text[]) AS u(i, q, k)`.execute(v.tx);
  await phanLo(v.tx, v.t, { ref, reason, keys: ds.map((d) => d.key) });
}
export async function tru(v: Viec, ref: string, kho: string, reason: Reason, ds: readonly Dich[]) {
  try { await takeStock(v.tx, v.t, kho, gop(ds), v.policy); } catch (e) {
    const d = (e as { details?: { code?: string } }).details;
    if (d?.code !== 'STOCK_INSUFFICIENT') throw e;
    throw Errors.conflict(`Kho ${kho} không đủ tồn để ${reason === 'transfer_out' ? 'xuất chuyển' : reason === 'adjust_out' ? 'xuất điều chỉnh' : 'bỏ nhận: hàng đã bán hoặc đã chuyển đi'}`, d);
  }
  await ghiMove(v, ref, kho, reason, ds, '-');
}
export async function cong(v: Viec, ref: string, kho: string, reason: Reason, ds: readonly Dich[]) {
  const m = gop(ds), is = [...m.keys()];
  await sql`UPDATE kiot_stock_balance b SET qty_base = b.qty_base + n.q, updated_at = now() FROM unnest(${is}::text[], ${is.map((i) => m.get(i)!)}::numeric[]) AS n(i, q)
    WHERE b.tenant_id = ${v.t}::bigint AND b.kho = ${kho} AND b.item_id = n.i`.execute(v.tx);
  await ghiMove(v, ref, kho, reason, ds, '');
}

export async function chenPhieu(v: Viec, h: { ref: string; no: string; date: string; from: Dau; to: Dau; note: string; returnOf?: string }, lines: readonly Dong[]) {
  const { rows } = await sql<{ id: string }>`INSERT INTO kiot_chuyen_kho (tenant_id, transfer_ref, transfer_no, doc_date, from_branch, from_kho, to_branch, to_kho, status, note, return_of, created_by, edited_by)
    VALUES (${v.t}::bigint, ${h.ref}, ${h.no}, ${h.date}::date, ${h.from.branch}, ${h.from.kho}, ${h.to.branch}, ${h.to.kho}, 'draft', ${h.note}, ${h.returnOf ?? null}, ${v.actor}, ${v.actor}) RETURNING id::text`.execute(v.tx);
  await chenDong(v, rows[0]!.id, lines);
}
async function chenDong(v: Viec, id: string, lines: readonly Dong[]) {
  for (const [pos, l] of lines.entries()) {
    await sql`INSERT INTO kiot_chuyen_kho_dong (tenant_id, transfer_id, line_key, pos, item_id, sku, name, unit, qty_base, note, lot_no, exp_date)
      VALUES (${v.t}::bigint, ${id}::bigint, ${l.line_key}, ${pos}, ${l.item_id}, ${l.sku}, ${l.name}, ${l.unit}, ${l.qty_base}::numeric, ${l.note}, ${l.lot_no ?? ''}, ${l.exp_date ?? null}::date)`.execute(v.tx);
  }
}
export async function suaNhap(v: Viec, p: Phieu, h: { from: Dau; to: Dau; note: string }, lines: readonly Dong[]) {
  await sql`DELETE FROM kiot_chuyen_kho_dong WHERE tenant_id = ${v.t}::bigint AND transfer_id = ${p.id}::bigint`.execute(v.tx);
  await sql`UPDATE kiot_chuyen_kho SET from_branch = ${h.from.branch}, from_kho = ${h.from.kho}, to_branch = ${h.to.branch}, to_kho = ${h.to.kho}, note = ${h.note}, edited_by = ${v.actor},
      version = version + 1, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
  await chenDong(v, p.id, lines);
}
const datTrangThai = (v: Viec, p: Phieu, status: string, reason = p.close_reason) => sql`UPDATE kiot_chuyen_kho SET status = ${status}, close_reason = ${reason}, version = version + 1, updated_at = now()
  WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
const items = (p: Phieu) => p.lines.map((l) => l.item_id);

/** Xuất: trừ kho gửi (`moi` = lập và xuất cùng lệnh, chưa có bản nháp nào được lưu). Kho nhận chưa đổi, hàng nằm "đang đi đường". */
export async function xuat(v: Viec, p: Phieu, moi: boolean) {
  await khoa(v, [p.from_kho, p.to_kho], items(p));
  await tru(v, p.transfer_ref, p.from_kho, 'transfer_out', dich(p, dongQty(p), (k) => roundKey(p.dot, k)));
  await sql`UPDATE kiot_chuyen_kho SET status = 'shipped', shipped_by = ${v.actor}, shipped_at = now(), version = version + ${moi ? 0 : 1}, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}

/** Nhận lần thứ n: cộng kho nhận đúng số thực nhận. Số thứ tự tính cả lần đã bỏ, không dùng lại. */
export async function nhan(v: Viec, p: Phieu, plan: readonly QtyLine[], status: string, note: string): Promise<number> {
  const n = p.receipts.reduce((m, r) => Math.max(m, r.n), 0) + 1;
  await khoa(v, [p.to_kho], items(p));
  await cong(v, p.transfer_ref, p.to_kho, 'transfer_in', dich(p, plan, (k) => `${n}:${k}`));
  await sql`INSERT INTO kiot_chuyen_kho_nhan (tenant_id, transfer_id, n, line_key, qty_base, note, received_by)
    SELECT ${v.t}::bigint, ${p.id}::bigint, ${n}, k, q, ${note}, ${v.actor} FROM unnest(${plan.map((l) => l.lineKey)}::text[], ${plan.map((l) => l.qty)}::numeric[]) AS u(k, q)`.execute(v.tx);
  await datTrangThai(v, p, status);
  return n;
}

/** [2026-12-27 01:16 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — biên bản chênh lệch là một lần xử lý như lần nhận, có nguyên nhân từng dòng. Giao thiếu, quay về: cộng lại kho gửi.
 *  Mất, quy trách nhiệm, hao hụt: kho nhận nhập rồi giảm ngay (hai dòng sổ, số dư không đổi), để hàng không treo trên đường và sổ kho thấy số mất. */
export async function lapBienBan(v: Viec, p: Phieu, plan: readonly (QtyLine & { cause: SettleCause })[], status: string, note: string): Promise<number> {
  const n = p.receipts.reduce((m, r) => Math.max(m, r.n), 0) + 1, key = (k: string) => `${n}:${k}`;
  const ve = dich(p, plan.filter((l) => backToSender(l.cause)), key), mat = dich(p, plan.filter((l) => !backToSender(l.cause)), key);
  await khoa(v, [p.from_kho, p.to_kho], items(p));
  if (ve.length) await cong(v, p.transfer_ref, p.from_kho, 'transfer_return', ve);
  await ghiMove(v, p.transfer_ref, p.to_kho, 'transfer_in', mat, '');
  await ghiMove(v, p.transfer_ref, p.to_kho, 'adjust', mat, '-');
  await sql`INSERT INTO kiot_chuyen_kho_nhan (tenant_id, transfer_id, n, line_key, qty_base, note, cause, received_by)
    SELECT ${v.t}::bigint, ${p.id}::bigint, ${n}, k, q, ${note}, c, ${v.actor} FROM unnest(${plan.map((l) => l.lineKey)}::text[], ${plan.map((l) => l.qty)}::numeric[], ${plan.map((l) => l.cause)}::text[]) AS u(k, q, c)`.execute(v.tx);
  await datTrangThai(v, p, status);
  return n;
}
/** Bỏ biên bản: lấy lại hàng đã trả về kho gửi (`giuKhoGui` = huỷ cả phiếu, phần đó ở yên kho gửi), xoá cặp nhập, giảm của phần mất. */
async function boBienBan(v: Viec, p: Phieu, n: number, giuKhoGui: boolean) {
  const rs = p.receipts.filter((r) => r.n === n && !r.cancelled_at), key = (k: string) => `${n}:${k}`, ql = (ve: boolean) => rs.filter((r) => backToSender(r.cause as SettleCause) === ve).map((r) => ({ lineKey: r.line_key, qty: r.qty_base }));
  const ve = dich(p, ql(true), key), mat = dich(p, ql(false), key);
  if (ve.length && !giuKhoGui) await tru(v, p.transfer_ref, p.from_kho, 'transfer_out', ve);
  await ghiMove(v, p.transfer_ref, p.to_kho, 'adjust', mat.map((d) => ({ ...d, key: `bo:${d.key}` })), '');
  await ghiMove(v, p.transfer_ref, p.to_kho, 'transfer_unreceive', mat, '-');
}

/** Bỏ một lần nhận: trừ lại kho nhận đúng số của lần đó. */
async function boLan(v: Viec, p: Phieu, n: number, giuKhoGui = false) {
  const rs = p.receipts.filter((r) => r.n === n && !r.cancelled_at);
  if (rs[0]?.cause) await boBienBan(v, p, n, giuKhoGui);
  else await tru(v, p.transfer_ref, p.to_kho, 'transfer_unreceive', dich(p, rs.map((r) => ({ lineKey: r.line_key, qty: r.qty_base })), (k) => `${n}:${k}`));
  await sql`UPDATE kiot_chuyen_kho_nhan SET cancelled_by = ${v.actor}, cancelled_at = now() WHERE tenant_id = ${v.t}::bigint AND transfer_id = ${p.id}::bigint AND n = ${n} AND cancelled_at IS NULL`.execute(v.tx);
}
export const lanConHieuLuc = (p: Phieu) => [...new Set(p.receipts.filter((r) => !r.cancelled_at).map((r) => r.n))].sort((a, b) => b - a);

export async function boNhanCuoi(v: Viec, p: Phieu, statusAfter: (left: QtyLine[]) => string): Promise<number> {
  const n = lanConHieuLuc(p)[0]!;
  await khoa(v, [p.from_kho, p.to_kho], items(p));
  await boLan(v, p, n);
  await datTrangThai(v, p, statusAfter(daNhan({ ...p, receipts: p.receipts.filter((r) => r.n !== n) })));
  return n;
}

/** Từ chối / huỷ: bỏ mọi lần nhận (từ lần cuối), rồi trả đủ số đã xuất về kho gửi. Phiếu nháp chỉ đổi trạng thái. */
export async function dong(v: Viec, p: Phieu, status: 'rejected' | 'cancelled', reason: string) {
  if (p.status !== 'draft') {
    await khoa(v, [p.from_kho, p.to_kho], items(p));
    for (const n of lanConHieuLuc(p)) await boLan(v, p, n, true);
    // phần biên bản đã trả về kho gửi thì không trả lần nữa
    const con = [...pendingQty(dongQty(p), veKhoGui(p))].map(([lineKey, qty]) => ({ lineKey, qty })).filter((l) => l.qty !== '0');
    await cong(v, p.transfer_ref, p.from_kho, 'transfer_return', dich(p, con, (k) => roundKey(p.dot, k)));
  }
  await datTrangThai(v, p, status, reason);
}

// [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — làm lại phiếu: đợt cũ khép bằng chuyển động ngược, đợt mới mang khoá riêng. Chỉ khi không còn lần nhận nào hiệu lực.
/** Quay lại chờ duyệt: hàng đang đi trả đủ về kho gửi, phiếu thành nháp của đợt sau. */
export async function boXuat(v: Viec, p: Phieu) {
  await khoa(v, [p.from_kho, p.to_kho], items(p));
  await cong(v, p.transfer_ref, p.from_kho, 'transfer_return', dich(p, dongQty(p), (k) => roundKey(p.dot, k)));
  await sql`UPDATE kiot_chuyen_kho SET status = 'draft', dot = dot + 1, shipped_by = NULL, shipped_at = NULL, version = version + 1, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}
/** Khôi phục phiếu bị từ chối: kho gửi xuất lại đúng số trên phiếu (thiếu tồn thì chặn). Nhận là bước riêng. */
export async function xuatLai(v: Viec, p: Phieu) {
  const q = { ...p, dot: p.dot + 1 };
  await khoa(v, [p.from_kho, p.to_kho], items(p));
  await tru(v, p.transfer_ref, p.from_kho, 'transfer_out', dich(q, dongQty(q), (k) => roundKey(q.dot, k)));
  await sql`UPDATE kiot_chuyen_kho SET status = 'shipped', dot = dot + 1, close_reason = '', shipped_by = ${v.actor}, shipped_at = now(), version = version + 1, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}
