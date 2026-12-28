// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:37 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — nạp phiếu chuyển tiền và danh mục của Kế toán (chi nhánh, ngân hàng, lý do) cho sổ quỹ và các action phiếu.
//   Tiền rời két = phiếu chi nhánh này gửi, không chọn ngân hàng gửi (cash-fund-service.php:660). Tiền vào két = phiếu nhận bằng tiền mặt, Kế toán đã xác nhận.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { money, today } from './nap.js';

export type CatalogKind = 'branch' | 'bank' | 'reason_payment' | 'reason_receipt';
export interface Muc { code: string; name: string }
export type DanhMuc = Record<CatalogKind, Muc[]>;

/** Danh mục đang dùng, theo mã. */
export async function loadCatalog(tx: Tx, t: string): Promise<DanhMuc> {
  const { rows } = await sql<Muc & { kind: CatalogKind }>`SELECT kind, code, name FROM kiot_ke_toan_danh_muc WHERE tenant_id = ${t}::bigint AND active ORDER BY code`.execute(tx);
  const out: DanhMuc = { branch: [], bank: [], reason_payment: [], reason_receipt: [] };
  for (const { kind, code, name } of rows) out[kind].push({ code, name });
  return out;
}

/** Tìm mã không phân biệt hoa thường; không có ⇒ 400 nói rõ chưa nối Kế toán hay mã lạ (cash-transfer-service.php normalize). */
export function pick(list: readonly Muc[], code: string, what: string): Muc {
  const m = list.find((x) => x.code.toUpperCase() === code.toUpperCase());
  if (m) return m;
  if (!list.length) throw Errors.validation(`Chưa nối phần mềm kế toán nên chưa có danh mục ${what}.`, { code: 'CATALOG_EMPTY', what });
  throw Errors.validation(`${what} ${code} không có trong danh mục của phần mềm kế toán.`, { code: 'NOT_IN_CATALOG', what, value: code });
}

export interface Phieu {
  transfer_ref: string; transfer_no: string; version: number; from_code: string; to_code: string; from_bank: string; to_bank: string; amount: string; transfer_date: string;
  shift: string; reason_code: string; recv_reason_code: string; description: string; confirmed_by: string | null; confirmed_at: Date | null; created_by: string;
  /** Quầy có két bị rút (L3-CA-CHUYEN-TIEN); trống = phiếu cũ hoặc chưa rõ quầy. */ quay: string;
}
const COT = sql`transfer_ref, transfer_no, version, from_code, to_code, from_bank, to_bank, amount::text, to_char(transfer_date, 'YYYY-MM-DD') AS transfer_date,
  shift, reason_code, recv_reason_code, description, confirmed_by, confirmed_at, created_by, coalesce((SELECT q.code FROM kiot_quay q WHERE q.id = quay_id), '') AS quay`;
const chuan = (p: Phieu): Phieu => ({ ...p, amount: money(p.amount) });

export async function loadPhieu(tx: Tx, t: string, ref: string, lock = false): Promise<Phieu> {
  const r = await sql<Phieu>`SELECT ${COT} FROM kiot_quy_chuyen WHERE tenant_id = ${t}::bigint AND transfer_ref = ${ref} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx);
  if (!r.rows[0]) throw Errors.notFound(`phiếu chuyển tiền ${ref}`);
  return chuan(r.rows[0]);
}

/** Phiếu chi nhánh này gửi hoặc nhận, mới nhất trước. */
export async function listPhieu(tx: Tx, t: string, cn: string): Promise<Phieu[]> {
  const r = await sql<Phieu>`SELECT ${COT} FROM kiot_quy_chuyen WHERE tenant_id = ${t}::bigint AND (from_code = ${cn} OR to_code = ${cn})
    ORDER BY transfer_date DESC, id DESC`.execute(tx);
  return r.rows.map(chuan);
}

/** Phiếu rút tiền mặt từ két chi nhánh này, từ ngày mở sổ, mới nhất trước. */
export async function cashOut(tx: Tx, t: string, cn: string, openDate: string): Promise<Phieu[]> {
  if (!cn) return [];
  const r = await sql<Phieu>`SELECT ${COT} FROM kiot_quy_chuyen WHERE tenant_id = ${t}::bigint AND from_code = ${cn} AND from_bank = '' AND transfer_date >= ${openDate}::date
    ORDER BY transfer_date DESC, id DESC`.execute(tx);
  return r.rows.map(chuan);
}

/** Tiền mặt nhận từ chi nhánh khác theo ngày phiếu, chỉ phiếu Kế toán đã xác nhận. */
export async function cashIn(tx: Tx, t: string, cn: string, openDate: string): Promise<Record<string, string>> {
  if (!cn) return {};
  const r = await sql<{ d: string; a: string }>`SELECT to_char(transfer_date, 'YYYY-MM-DD') AS d, sum(amount)::text AS a FROM kiot_quy_chuyen
    WHERE tenant_id = ${t}::bigint AND to_code = ${cn} AND to_bank = '' AND confirmed_at IS NOT NULL AND transfer_date >= ${openDate}::date GROUP BY 1`.execute(tx);
  return Object.fromEntries(r.rows.map((x) => [x.d, money(x.a)]));
}

/** Sửa được: lập hôm nay, Kế toán chưa xác nhận (ketoanQuy.ts:133 can_edit). Chi nhánh gửi do action kiểm. */
export const editable = (p: Phieu) => !p.confirmed_at && p.transfer_date === today();
const ten = (list: readonly Muc[], code: string) => { const x = list.find((i) => i.code === code); return x ? `${x.code} — ${x.name}` : code; };

export function viewPhieu(p: Phieu, dm: DanhMuc, cn: string) {
  return {
    ...p, confirmed_at: p.confirmed_at?.toISOString() ?? null, from_label: ten(dm.branch, p.from_code), to_label: ten(dm.branch, p.to_code),
    from_bank_label: p.from_bank ? ten(dm.bank, p.from_bank) : 'Tiền mặt két', to_bank_label: p.to_bank ? ten(dm.bank, p.to_bank) : 'Tiền mặt',
    status: p.confirmed_at ? 'confirmed' as const : 'pending' as const, status_label: p.confirmed_at ? 'Kế toán đã xác nhận' : 'Chờ kế toán xác nhận',
    can_edit: editable(p) && p.from_code === cn,
  };
}
