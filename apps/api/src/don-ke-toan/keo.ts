// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:00 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — kéo phiếu bán lẻ kế toán lập (BH10 đã duyệt) về bản sao chỉ đọc. Chỉ đọc bên Kế toán. Lời gọi HTTP luôn nằm ngoài giao dịch CSDL.
//   7 ngày gần nhất mỗi 5 phút, đủ 92 ngày mỗi ngày một lần (mức tối đa của open-pos@104b3075:includes/class-tgs-pos-ketoan-orders-rest.php:37). Phiếu bỏ duyệt không còn trong khoảng vừa đọc thì xoá khỏi bản sao.
import { sql } from 'kysely';
import { db } from '@bizcity/platform/db/client';
import { eachSite } from '@bizcity/platform/core/events';
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';
import type { Tx } from '../ban-hang/nap.js';
import { acrossShops, DUE_WORK } from '../moi-cua-hang.js';
import { KetoanApiAdapter, KetoanApiError } from '../ke-toan/http.js';
import type { ReaderFactory } from '../ke-toan/keo-ve.js';
import { readApiKey, shopConnection } from '../ke-toan/ket-noi.js';
import type { LedgerReader } from '../ke-toan/port.js';
import { ledgerSale, type LedgerSale } from './phieu.js';

const httpReader: ReaderFactory = (c) => new KetoanApiAdapter({ ...c, timeoutMs: 20_000 });
const EVERY_MIN = 5, FULL_EVERY_HOURS = 24, RECENT_DAYS = 7, PAGE = 500, MAX_PAGES = 40;
/** Bản sao giữ đúng chừng này ngày, tính cả hôm nay; cũ hơn thì không còn được đọc lại nên không giữ. */
export const KEEP_DAYS = 92;
const inTx = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => db.transaction().execute((trx) => fn(trx as unknown as Tx));
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const back = (day: string, n: number) => new Date(Date.parse(day) - n * 86_400_000).toISOString().slice(0, 10);

export type Problem = '' | 'permission' | 'missing' | 'unreachable' | 'bad_rows';
const problemOf = (e: KetoanApiError): Problem => (e.code === 'HTTP_401' || e.code === 'HTTP_403' ? 'permission' : e.code === 'HTTP_404' ? 'missing' : 'unreachable');

const pathOf = (from: string, page: number, size: number) => `/api/v1/m/phieu-ban/docs?${new URLSearchParams({ docType: 'sale', status: 'approved', saleType: 'retail', from, page: String(page), pageSize: String(size) })}`;
const SAY: Record<Problem, string> = { '': '', bad_rows: '', permission: 'khoá thiếu quyền phieu-ban:read', missing: 'Kế toán chưa có mô-đun phiếu bán', unreachable: 'Kế toán không trả lời' };
/** [2026-12-28 09:00 AM Johnny Chu - Chu Hoàng Anh] L2-QUYEN-PB — hỏi thử một phiếu cho màn tự kiểm. Chuỗi rỗng = đọc được; khác rỗng = lý do. */
export async function salesReadable(r: LedgerReader): Promise<string> {
  try { await r.list(pathOf(vnToday(), 1, 1)); return ''; } catch (e) { if (!(e instanceof KetoanApiError)) throw e; return `${SAY[problemOf(e)]} (${e.code})`; }
}

/** Mọi phiếu từ ngày này trở đi, kể cả phiếu ghi ngày sau hôm nay. Đọc không hết trang thì ném, không trả nửa chừng. */
async function readSales(r: LedgerReader, from: string): Promise<{ sales: Map<string, LedgerSale>; bad: string[] }> {
  const sales = new Map<string, LedgerSale>(), bad: string[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const rows = await r.list(pathOf(from, page, PAGE));
    for (const x of rows) {
      try { const s = ledgerSale(x); if (s && s.doc_date >= from) sales.set(s.doc_id, s); } catch { bad.push(String(x.id ?? '')); } // nuot-loi: phiếu sai khuôn bỏ riêng, nêu ở cột problem
    }
    if (rows.length < PAGE) return { sales, bad };
  }
  throw new KetoanApiError('TOO_MANY', 'Quá nhiều phiếu bán trong khoảng ngày');
}

/** Thay phần từ `from` trở đi bằng đúng những gì vừa đọc. Phiếu đọc hỏng thì giữ bản đang có. */
async function store(tx: Tx, t: string, from: string, got: { sales: Map<string, LedgerSale>; bad: string[] }): Promise<void> {
  const rows = [...got.sales.values()], keep = [...got.sales.keys(), ...got.bad];
  await sql`DELETE FROM kiot_ban_ke_toan WHERE tenant_id = ${t}::bigint AND (doc_date < ${back(vnToday(), KEEP_DAYS - 1)}::date OR (doc_date >= ${from}::date AND NOT doc_id = ANY (${keep}::text[])))`.execute(tx);
  for (let i = 0; i < rows.length; i += 200) await sql`
    INSERT INTO kiot_ban_ke_toan (tenant_id, doc_id, doc_no, doc_date, chi_nhanh, created_at, partner_code, partner_name, before_tax, tax, total, paid, payments, lines, channel, note)
    SELECT ${t}::bigint, x.doc_id, x.doc_no, x.doc_date, x.branch, x.created_at, x.partner_code, x.partner_name, x.before_tax, x.tax, x.total, x.paid, x.payments, x.lines, x.channel, x.note
      FROM jsonb_to_recordset(${JSON.stringify(rows.slice(i, i + 200))}::jsonb) AS x(doc_id text, doc_no text, doc_date date, branch text, created_at timestamptz, partner_code text, partner_name text,
        before_tax numeric, tax numeric, total numeric, paid numeric, payments jsonb, lines jsonb, channel text, note text)
    ON CONFLICT (tenant_id, doc_id) DO UPDATE SET doc_no = EXCLUDED.doc_no, doc_date = EXCLUDED.doc_date, chi_nhanh = EXCLUDED.chi_nhanh, created_at = EXCLUDED.created_at, partner_code = EXCLUDED.partner_code,
      partner_name = EXCLUDED.partner_name, before_tax = EXCLUDED.before_tax, tax = EXCLUDED.tax, total = EXCLUDED.total, paid = EXCLUDED.paid, payments = EXCLUDED.payments, lines = EXCLUDED.lines,
      channel = EXCLUDED.channel, note = EXCLUDED.note, pulled_at = now()`.execute(tx);
}

export interface SalesPull { asked: 'none' | 'recent' | 'full'; docs: number; problem: Problem }

async function pullInTenant(t: string, makeReader: ReaderFactory): Promise<SalesPull> {
  const plan = await inTx(async (tx) => {
    const shop = await shopConnection(tx, t), apiKey = shop?.ready ? await readApiKey(tx, t) : null;
    if (!shop || !apiKey) return null;
    const remote = `${shop.base_url} ${shop.remote_tenant}`;
    const m = (await sql<{ same: boolean; wait: boolean; full: boolean }>`SELECT remote = ${remote} AS same, tried_at > clock_timestamp() - make_interval(mins => ${EVERY_MIN}) AS wait,
        coalesce(full_at > clock_timestamp() - make_interval(hours => ${FULL_EVERY_HOURS}), false) AS full FROM kiot_ban_ke_toan_moc WHERE tenant_id = ${t}::bigint`.execute(tx)).rows[0];
    return m?.same && m.wait ? null : { remote, moved: Boolean(m && !m.same), full: !m?.same || !m.full, reader: makeReader({ baseUrl: shop.base_url, apiKey }) };
  });
  if (!plan) return { asked: 'none', docs: 0, problem: '' };
  const asked = plan.full ? 'full' : 'recent', from = back(vnToday(), (plan.full ? KEEP_DAYS : RECENT_DAYS) - 1);
  // đổi nơi nối: phiếu của nơi cũ không còn là của cửa hàng này nữa, bỏ ngay cả khi nơi mới chưa trả lời
  const mark = (tx: Tx, problem: Problem, ok: boolean) => sql`
    INSERT INTO kiot_ban_ke_toan_moc AS m (tenant_id, remote, tried_at, ok_at, full_at, covered_from, problem)
    VALUES (${t}::bigint, ${plan.remote}, clock_timestamp(), ${ok ? sql`clock_timestamp()` : null}, ${ok && plan.full ? sql`clock_timestamp()` : null}, ${ok && plan.full ? from : null}::date, ${problem})
    ON CONFLICT (tenant_id) DO UPDATE SET remote = EXCLUDED.remote, tried_at = EXCLUDED.tried_at, problem = EXCLUDED.problem,
      ok_at = coalesce(EXCLUDED.ok_at, CASE WHEN m.remote = EXCLUDED.remote THEN m.ok_at END), full_at = coalesce(EXCLUDED.full_at, CASE WHEN m.remote = EXCLUDED.remote THEN m.full_at END),
      covered_from = coalesce(EXCLUDED.covered_from, CASE WHEN m.remote = EXCLUDED.remote THEN m.covered_from END)`.execute(tx);
  const drop = async (tx: Tx) => { if (plan.moved) await sql`DELETE FROM kiot_ban_ke_toan WHERE tenant_id = ${t}::bigint`.execute(tx); };
  try {
    const got = await readSales(plan.reader, from), problem: Problem = got.bad.length ? 'bad_rows' : '';
    await inTx(async (tx) => { await drop(tx); await store(tx, t, from, got); await mark(tx, problem, true); });
    return { asked, docs: got.sales.size, problem };
  } catch (e) {
    if (!(e instanceof KetoanApiError)) throw e;
    const problem = problemOf(e); // giữ bản đang có; lượt sau hỏi lại
    await inTx(async (tx) => { await drop(tx); await mark(tx, problem, false); });
    return { asked, docs: 0, problem };
  }
}

export function pullSales(tenantId: string, makeReader: ReaderFactory = httpReader): Promise<SalesPull> {
  const siteId = currentRequest()?.siteId, id = `kiot-phieu-ban-${tenantId}-${Date.now()}`;
  return withRequestContext({ requestId: id, correlationId: id, tenantId, ...(siteId ? { siteId } : {}) }, () => pullInTenant(tenantId, makeReader));
}

/** Vòng nền của runner lõi (server.ts › loops). Cửa hàng này hỏng không chặn cửa hàng khác. */
export const ledgerSalesLoop = {
  name: 'kiot.accounting-sales-pull',
  everyMs: 60_000,
  run: (onSiteError: (siteId: string, err: unknown) => void): Promise<void> => eachSite(async () => {
    // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tìm cửa hàng đã nối, đang mở
    const shops = await acrossShops(DUE_WORK, async (tx) => (await sql<{ id: string }>`SELECT tenant_id::text AS id FROM kiot_accounting_shop
      WHERE enabled AND paused_at IS NULL AND (open_until IS NULL OR open_until <= clock_timestamp()) ORDER BY tenant_id`.execute(tx)).rows);
    const errors: unknown[] = [];
    for (let i = 0; i < shops.length; i += 5) await Promise.all(shops.slice(i, i + 5).map((s) => pullSales(s.id).catch((e: unknown) => { errors.push(e); })));
    if (errors.length) throw errors[0];
  }, onSiteError),
};
