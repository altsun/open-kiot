// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:59 PM Johnny Chu - Chu Hoàng Anh] P4-4 — tự kiểm danh mục hai bên. Phiếu chuyển kho gửi thẳng mã kho của Kiot (chuyen-kho.ts) nên mã kho hai bên phải trùng, đúng cả chi nhánh; mã lệch thì Kế toán từ chối hoặc ghi vào kho khác.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { SHIP_COLLECT_KEY, switchOn } from '../ban-hang/cai-dat.js';
import { KetoanApiError } from './http.js';
import { readCatalog } from './keo-ve.js';
import type { LedgerReader } from './port.js';
import { SHIP_REASON } from './tien-ship.js';
import type { CheckLine } from './tu-kiem.js';

const cut = (xs: string[]) => xs.join(' · ').slice(0, 1000);

/** Kho Kiot đang dùng: kho của quầy còn mở (kèm chi nhánh quầy khai) và kho còn tồn dù không quầy nào gắn (kho tổng). */
const kiotWarehouses = async (tx: Tx, t: string) => (await sql<{ kho: string; branches: string[]; counters: string[] }>`
  SELECT kho, array_remove(array_agg(DISTINCT chi_nhanh), '') AS branches, array_remove(array_agg(DISTINCT quay), '') AS counters FROM (
    SELECT kho, btrim(chi_nhanh) AS chi_nhanh, code AS quay FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL
    UNION ALL SELECT DISTINCT kho, '', '' FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND qty_base <> 0) x
  GROUP BY kho ORDER BY kho`.execute(tx)).rows;

export async function checkWarehouses(tx: Tx, t: string, reader: LedgerReader): Promise<CheckLine> {
  const theirs = new Map((await reader.list('/api/v1/warehouses')).map((w) => [String(w.code), w]));
  const mine = await kiotWarehouses(tx, t), bad: string[] = [];
  for (const w of mine) {
    const at = w.counters.length ? ` (quầy ${w.counters.join(', ')})` : '';
    if (!w.kho) { bad.push(`Quầy ${w.counters.join(', ')} chưa khai kho`); continue; }
    const k = theirs.get(w.kho);
    if (!k) { bad.push(`Kế toán không có kho ${w.kho}${at}`); continue; }
    if (k.isActive === false) bad.push(`Kho ${w.kho}${at} đã ngừng dùng ở Kế toán`);
    const other = w.branches.filter((b) => b !== k.branchCode);
    if (other.length) bad.push(`Kho ${w.kho}${at} ở Kiot thuộc chi nhánh ${other.join(', ')}, ở Kế toán thuộc ${String(k.branchCode)}`);
  }
  return { code: 'WAREHOUSE', level: bad.length ? 'fail' : 'ok', message: bad.length ? cut(bad) : `${mine.length} kho trùng mã và chi nhánh với Kế toán` };
}

export async function checkCashCatalog(reader: LedgerReader): Promise<CheckLine> {
  const { catalog: c, skipped } = await readCatalog(reader), sum = `${c.branch.length} chi nhánh, ${c.bank.length} ngân hàng, ${c.reason_payment.length} lý do chi, ${c.reason_receipt.length} lý do thu`;
  if (skipped.length) return { code: 'CASH_CATALOG', level: 'warn', message: cut([`Kéo được ${sum}. Bỏ qua mã Kiot không giữ được: ${skipped.join(', ')}`]) };
  return { code: 'CASH_CATALOG', level: 'ok', message: `Kéo được ${sum}` };
}

// [2026-12-28 02:30 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — tiền ship thu hộ cần lý do loại journal có đủ hai tài khoản; Kế toán chỉ tự thêm cho đơn vị có sẵn lúc nâng cấp (open-ketoan db/migrations/0230)
/** Quyền gửi phiếu kế toán không hỏi trước được qua khoá API: thiếu thì chứng từ báo LEDGER_PERMISSION ở hàng đợi. */
export async function checkShipReason(reader: LedgerReader): Promise<CheckLine> {
  const r = (await reader.list('/api/v1/posting/reasons')).find((x) => x.code === SHIP_REASON);
  const wrong = !r ? 'chưa có' : r.isActive === false ? 'đã ngừng dùng' : r.kind !== 'journal' ? 'không phải loại phiếu kế toán' : !r.debitAccount || !r.creditAccount ? 'chưa khai đủ tài khoản Nợ, Có' : '';
  return wrong ? { code: 'SHIP_REASON', level: 'fail', message: `Lý do ${SHIP_REASON} ở Kế toán ${wrong}: tiền ship thu hộ chưa chuyển được sang tiền giữ hộ. Khai Nợ 1311 / Có 33888 rồi gửi lại phiếu` }
    : { code: 'SHIP_REASON', level: 'ok', message: `Lý do ${SHIP_REASON} đã khai: Nợ ${String(r!.debitAccount)} / Có ${String(r!.creditAccount)}. Khoá API cần quyền ke-toan:journal-entry-create và ke-toan:journal-entry-cancel` };
}

/** Khoá thiếu quyền đọc danh mục thì cả hai mục hỏng kèm lý do. */
export async function checkCatalogs(tx: Tx, t: string, reader: LedgerReader): Promise<CheckLine[]> {
  const run = async (code: string, fn: () => Promise<CheckLine>): Promise<CheckLine> => {
    try { return await fn(); } catch (e) {
      if (!(e instanceof KetoanApiError)) throw e;
      return { code, level: 'fail', message: `Không đọc được danh mục của Kế toán (khoá cần catalog:read): ${e.code}: ${e.message}` };
    }
  };
  return [await run('WAREHOUSE', () => checkWarehouses(tx, t, reader)), await run('CASH_CATALOG', () => checkCashCatalog(reader)),
    ...(await switchOn(tx as never, t, SHIP_COLLECT_KEY) ? [await run('SHIP_REASON', () => checkShipReason(reader))] : [])];
}
