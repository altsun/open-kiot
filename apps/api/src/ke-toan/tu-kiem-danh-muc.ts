// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:59 PM Johnny Chu - Chu Hoàng Anh] P4-4 — tự kiểm danh mục hai bên. Phiếu chuyển kho gửi thẳng mã kho của Kiot (chuyen-kho.ts) nên mã kho hai bên phải trùng, đúng cả chi nhánh; mã lệch thì Kế toán từ chối hoặc ghi vào kho khác.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { CASH_DIFF_KEY, SHIP_COLLECT_KEY, switchOn } from '../ban-hang/cai-dat.js';
import { KetoanApiError } from './http.js';
import { readCatalog } from './keo-ve.js';
import { OVER_REASON, SHORT_REASON, branchPartner } from './lech-ket.js';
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
const reasonProblem = (r: Record<string, unknown> | undefined) => !r ? 'chưa có' : r.isActive === false ? 'đã ngừng dùng' : r.kind !== 'journal' ? 'không phải loại phiếu kế toán' : !r.debitAccount || !r.creditAccount ? 'chưa khai đủ tài khoản Nợ, Có' : '';
export async function checkShipReason(reader: LedgerReader): Promise<CheckLine> {
  const r = (await reader.list('/api/v1/posting/reasons')).find((x) => x.code === SHIP_REASON), wrong = reasonProblem(r);
  return wrong ? { code: 'SHIP_REASON', level: 'fail', message: `Lý do ${SHIP_REASON} ở Kế toán ${wrong}: tiền ship thu hộ chưa chuyển được sang tiền giữ hộ. Khai Nợ 1311 / Có 33888 rồi gửi lại phiếu` }
    : { code: 'SHIP_REASON', level: 'ok', message: `Lý do ${SHIP_REASON} đã khai: Nợ ${String(r!.debitAccount)} / Có ${String(r!.creditAccount)}. Khoá API cần quyền ke-toan:journal-entry-create và ke-toan:journal-entry-cancel` };
}

// [2026-12-28 08:54 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET — chênh lệch két cần hai lý do và đối tượng CN-<chi nhánh>; Kế toán không tự thêm đối tượng cho phiếu kế toán (open-ketoan posting.service.ts:110-119). Chỉ kiểm khi cửa hàng có dùng ca
const shiftBranches = async (tx: Tx, t: string) => (await sql<{ b: string }>`SELECT DISTINCT q.chi_nhanh AS b FROM kiot_quay q WHERE q.tenant_id = ${t}::bigint AND q.archived_at IS NULL AND q.chi_nhanh <> ''
  AND EXISTS (SELECT 1 FROM kiot_ca c WHERE c.tenant_id = q.tenant_id AND c.quay_id = q.id) ORDER BY 1`.execute(tx)).rows.map((r) => r.b);
export async function checkCashDiff(reader: LedgerReader, branches: readonly string[]): Promise<CheckLine> {
  const theirs = await reader.list('/api/v1/posting/reasons'), bad: string[] = [];
  for (const code of [SHORT_REASON, OVER_REASON]) { const wrong = reasonProblem(theirs.find((x) => x.code === code)); if (wrong) bad.push(`Lý do ${code} ở Kế toán ${wrong}`); }
  for (const b of branches) if (!(await reader.list(`/api/v1/partners?search=${encodeURIComponent(branchPartner(b))}`)).some((p) => p.code === branchPartner(b))) bad.push(`Kế toán chưa có đối tượng ${branchPartner(b)}`);
  return bad.length ? { code: 'CASH_DIFF', level: 'fail', message: cut([...bad, 'phiếu chênh lệch két khi chốt ca sẽ bị dừng']) }
    : { code: 'CASH_DIFF', level: 'ok', message: `Hai lý do chênh lệch két và đối tượng của ${branches.length} chi nhánh đã khai` };
}

/** Khoá thiếu quyền đọc danh mục thì cả hai mục hỏng kèm lý do. */
export async function checkCatalogs(tx: Tx, t: string, reader: LedgerReader): Promise<CheckLine[]> {
  const run = async (code: string, fn: () => Promise<CheckLine>): Promise<CheckLine> => {
    try { return await fn(); } catch (e) {
      if (!(e instanceof KetoanApiError)) throw e;
      return { code, level: 'fail', message: `Không đọc được danh mục của Kế toán (khoá cần catalog:read): ${e.code}: ${e.message}` };
    }
  };
  const branches = await switchOn(tx as never, t, CASH_DIFF_KEY) ? await shiftBranches(tx, t) : [];
  return [await run('WAREHOUSE', () => checkWarehouses(tx, t, reader)), await run('CASH_CATALOG', () => checkCashCatalog(reader)),
    ...(branches.length ? [await run('CASH_DIFF', () => checkCashDiff(reader, branches))] : []),
    ...(await switchOn(tx as never, t, SHIP_COLLECT_KEY) ? [await run('SHIP_REASON', () => checkShipReason(reader))] : [])];
}
