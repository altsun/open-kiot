// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — cổng ngân hàng: nơi đọc giao dịch của tài khoản nhận tiền. Chưa nối cổng thật nào; test và E2E gắn cổng giả lập. Mỗi tài khoản hỏi ngân hàng tối đa một lần mỗi 3 giây, các quầy dùng chung kết quả (open-pos functions/ajax/class-tgs-pos-vietinbank-check.php).
import { Errors } from '@bizcity/platform/core/errors';
import { matchTransfer, type BankMatch, type BankTxn } from '@open-kiot/retail-kernel';

export interface BankQuery { tenantId: string; branch: string; bin: string; account: string; /** YYYY-MM-DD, gồm cả hai đầu */ from: string; to: string; /** từ 0 */ page: number; size: number }
export interface BankPage { total: number; rows: BankTxn[] }
export interface BankGateway { name: string; list(q: BankQuery): Promise<BankPage>; /** trang của giao dịch trên cổng của ngân hàng */ detailUrl?(id: string): string }

let gateway: BankGateway | null = null;
/** Gắn cổng lúc khởi động; trả hàm gỡ. */
export function registerBankGateway(g: BankGateway): () => void { gateway = g; shots.clear(); return () => { gateway = null; shots.clear(); }; }
export const bankGateway = (): BankGateway | null => gateway;

const TIMEOUT_MS = 8_000, SHARE_MS = 3_000, SCAN_SIZE = 100, SCAN_PAGES = 10;
async function ask(g: BankGateway, q: BankQuery): Promise<BankPage> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([g.list(q), new Promise<never>((_ok, no) => { timer = setTimeout(() => no(new Error('quá thời gian')), TIMEOUT_MS); })]);
  } catch { throw Errors.conflict(`${g.name} không trả lời: thử lại sau ít giây, hoặc kiểm tiền trên ứng dụng ngân hàng`, { code: 'BANK_UNAVAILABLE' }); }
  finally { clearTimeout(timer); }
}
export async function listTxns(q: BankQuery): Promise<BankPage> {
  if (!gateway) throw Errors.conflict('Chưa nối cổng ngân hàng: chưa xem được giao dịch. Kiểm tiền trên ứng dụng ngân hàng', { code: 'BANK_NOT_CONNECTED' });
  return ask(gateway, q);
}

type Shot = { at: number; rows: Promise<BankTxn[]> };
const shots = new Map<string, Shot>();
async function scan(g: BankGateway, q: Omit<BankQuery, 'page' | 'size'>): Promise<BankTxn[]> {
  const all: BankTxn[] = [];
  for (let page = 0; page < SCAN_PAGES; page++) {
    const r = await ask(g, { ...q, page, size: SCAN_SIZE });
    all.push(...r.rows);
    if (r.rows.length < SCAN_SIZE || all.length >= r.total) break;
  }
  return all;
}
/** Tìm giao dịch của một đơn; chưa nối cổng thì null. */
export async function findTransfer(q: Omit<BankQuery, 'page' | 'size'>, saleNo: string, amount: string, now = Date.now()): Promise<BankMatch | null> {
  if (!gateway) return null;
  for (const [k, s] of shots) if (now - s.at >= SHARE_MS) shots.delete(k);
  const key = JSON.stringify([q.tenantId, q.branch, q.bin, q.account, q.from, q.to]);
  let shot = shots.get(key);
  if (!shot) { shot = { at: now, rows: scan(gateway, q) }; shots.set(key, shot); }
  return matchTransfer(await shot.rows, saleNo, amount);
}
