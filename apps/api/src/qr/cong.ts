// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — cổng ngân hàng: nơi đọc giao dịch của tài khoản nhận tiền. Chưa nối cổng thật nào; test và E2E gắn cổng giả lập. Mỗi tài khoản hỏi ngân hàng tối đa một lần mỗi 3 giây, các quầy dùng chung kết quả (open-pos functions/ajax/class-tgs-pos-vietinbank-check.php).
// [2026-12-28 01:32 AM Johnny Chu - Chu Hoàng Anh] L2-QR-CHO — lời gọi ngân hàng chạy nền, yêu cầu chỉ chờ ngắn: ngân hàng chậm không giữ giao dịch CSDL.
import { Errors } from '@bizcity/platform/core/errors';
import { matchTransfer, type BankMatch, type BankTxn } from '@open-kiot/retail-kernel';

export interface BankQuery { tenantId: string; branch: string; bin: string; account: string; /** YYYY-MM-DD, gồm cả hai đầu */ from: string; to: string; /** từ 0 */ page: number; size: number }
export interface BankPage { total: number; rows: BankTxn[] }
export interface BankGateway { name: string; list(q: BankQuery): Promise<BankPage>; /** trang của giao dịch trên cổng của ngân hàng */ detailUrl?(id: string): string }

let gateway: BankGateway | null = null;
/** Gắn cổng lúc khởi động; trả hàm gỡ. */
export function registerBankGateway(g: BankGateway): () => void { gateway = g; shots.clear(); return () => { gateway = null; shots.clear(); }; }
export const bankGateway = (): BankGateway | null => gateway;

const TIMEOUT_MS = 8_000, SCAN_MS = 15_000, SHARE_MS = 3_000, SCAN_SIZE = 100, SCAN_PAGES = 10;
/** Hạn chờ của một yêu cầu. Lời gọi ngân hàng chạy nền, không theo giao dịch CSDL: quá hạn thì trả lời "đang hỏi", lần hỏi sau đọc kết quả. */
const WAIT_MS = 1_000, LIST_WAIT_MS = 3_000;
const down = (g: BankGateway) => Errors.conflict(`${g.name} không trả lời: thử lại sau ít giây, hoặc kiểm tiền trên ứng dụng ngân hàng`, { code: 'BANK_UNAVAILABLE' });
/** Chờ tối đa `ms`; quá hạn thì trả `late`, việc kia vẫn chạy tiếp. */
async function within<T, L>(job: Promise<T>, ms: number, late: () => L): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([job, new Promise<L>((ok, no) => { timer = setTimeout(() => { try { ok(late()); } catch (e) { no(e as Error); } }, ms); })]); }
  finally { clearTimeout(timer); }
}
async function ask(g: BankGateway, q: BankQuery): Promise<BankPage> {
  try { return await within(g.list(q), TIMEOUT_MS, () => { throw new Error('quá thời gian'); }); } catch { throw down(g); }
}

type Shot = { /** lúc có kết quả; null = đang hỏi */ at: number | null; got: Promise<unknown> };
const shots = new Map<string, Shot>();
/** Một câu hỏi một lần: đang hỏi thì mọi quầy cùng chờ, có kết quả thì dùng chung 3 giây. */
function shared<T>(key: string, make: () => Promise<T>, now: number): Promise<T> {
  for (const [k, s] of shots) if (s.at !== null && now - s.at >= SHARE_MS) shots.delete(k);
  let s = shots.get(key);
  if (!s) {
    const start = Date.now(), one: Shot = { at: null, got: make() }, done = () => { one.at = now + Date.now() - start; };
    one.got.then(done, done);
    shots.set(key, (s = one));
  }
  return s.got as Promise<T>;
}
/** Trang danh sách: đã đưa kết quả cho người xem thì lần bấm sau hỏi lại ngân hàng; chỉ giữ kết quả tới sau hạn chờ để lần sau đọc. */
export async function listTxns(q: BankQuery, now = Date.now()): Promise<BankPage> {
  const g = gateway;
  if (!g) throw Errors.conflict('Chưa nối cổng ngân hàng: chưa xem được giao dịch. Kiểm tiền trên ứng dụng ngân hàng', { code: 'BANK_NOT_CONNECTED' });
  const key = JSON.stringify(q);
  const page = await within(shared(key, () => ask(g, q), now), LIST_WAIT_MS, () => { throw Errors.conflict(`${g.name} trả lời chậm: bấm xem lại sau ít giây`, { code: 'BANK_SLOW' }); });
  shots.delete(key);
  return page;
}

async function scan(g: BankGateway, q: Omit<BankQuery, 'page' | 'size'>): Promise<BankTxn[]> {
  const all: BankTxn[] = [], start = Date.now();
  for (let page = 0; page < SCAN_PAGES; page++) {
    if (Date.now() - start >= SCAN_MS) throw down(g);
    const r = await ask(g, { ...q, page, size: SCAN_SIZE });
    all.push(...r.rows);
    if (r.rows.length < SCAN_SIZE || all.length >= r.total) break;
  }
  return all;
}
/** Tìm giao dịch của một đơn; chưa nối cổng thì null, ngân hàng chưa trả lời kịp thì 'checking'. */
export async function findTransfer(q: Omit<BankQuery, 'page' | 'size'>, saleNo: string, amount: string, now = Date.now()): Promise<BankMatch | 'checking' | null> {
  const g = gateway;
  if (!g) return null;
  const rows = await within(shared(JSON.stringify([q.tenantId, q.branch, q.bin, q.account, q.from, q.to]), () => scan(g, q), now), WAIT_MS, () => null);
  return rows ? matchTransfer(rows, saleNo, amount) : 'checking';
}
