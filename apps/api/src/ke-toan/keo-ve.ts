// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:55 PM Johnny Chu - Chu Hoàng Anh] P4-3KV — kéo từ Kế toán về hai thứ phiếu chuyển tiền cần: danh mục (chi nhánh, ngân hàng, lý do) và xác nhận đã nhận tiền.
//   Đọc đúng các đường máy bán OpenPOS đang đọc (open-pos@104b3075:react/src/features/quy/ketoanQuy.ts:101-120). Chỉ đọc bên Kế toán; ghi bên Kiot qua hàm của sổ quỹ (quy/chuyen-tien-ke-toan.ts).
import { sql } from 'kysely';
import { db } from '@bizcity/platform/db/client';
import { eachSite, emitEvent } from '@bizcity/platform/core/events';
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';
import type { Tx } from '../ban-hang/nap.js';
import { acrossShops, DUE_WORK } from '../moi-cua-hang.js';
import { saveCatalog, setConfirmation, type CatalogInput } from '../quy/chuyen-tien-ke-toan.js';
import { KetoanApiAdapter, KetoanApiError } from './http.js';
import { readApiKey, shopConnection } from './ket-noi.js';
import type { LedgerReader } from './port.js';
import { keoTonHoaDon } from '../ton-hoa-don/keo.js'; // L4-TON-Z

export type ReaderFactory = (c: { baseUrl: string; apiKey: string }) => LedgerReader;
const httpReader: ReaderFactory = (c) => new KetoanApiAdapter({ ...c, timeoutMs: 20_000 });

const SYSTEM = 'system:kiot.accounting-pull';
const CATALOG_EVERY_MIN = 10;
// [2026-12-27 05:27 PM Johnny Chu - Chu Hoàng Anh] P4-3KV — cửa Kế toán nhận 20.000 ký tự (document.routes.ts:200) nhưng Nginx đứng trước mặc định chỉ nhận dòng yêu cầu 8 KB: mỗi mã phiếu mã hoá xong dài khoảng 50 ký tự
const KEYS_PER_CALL = 100;
const CONFIRMED_RECHECK_DAYS = 62; // Kế toán bỏ xác nhận được; phiếu cũ hơn thì thôi hỏi lại
const inTx = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => db.transaction().execute((trx) => fn(trx as unknown as Tx));

/** Mã Kiot giữ được: chi nhánh như cột chi nhánh của quầy, còn lại không khoảng trắng. Mã khác khuôn thì bỏ riêng mã đó và nêu ra, không làm hỏng cả lượt. */
const CODE = { branch: /^[A-Z0-9_.-]{1,20}$/, other: /^\S{1,40}$/ };

export async function readCatalog(r: LedgerReader): Promise<{ catalog: Required<CatalogInput>; skipped: string[] }> {
  const [branches, banks, reasons] = [await r.list('/api/v1/branches'), await r.list('/api/v1/bank-accounts'), await r.list('/api/v1/posting/reasons')];
  const skipped: string[] = [];
  const pick = (rows: Record<string, unknown>[], what: string, re: RegExp, name: (x: Record<string, unknown>) => string) => {
    const seen = new Set<string>(), out: { code: string; name: string }[] = [];
    for (const x of rows) {
      if (x.isActive === false) continue;
      const code = String(x.code ?? '');
      if (!re.test(code) || seen.has(code.toUpperCase())) { skipped.push(`${what} "${code}"`); continue; }
      seen.add(code.toUpperCase());
      out.push({ code, name: (name(x).trim() || code).slice(0, 200) });
    }
    return out;
  };
  const named = (x: Record<string, unknown>) => String(x.name ?? '');
  const reason = (kind: string, what: string) => pick(reasons.filter((x) => x.kind === kind), what, CODE.other, named);
  return { catalog: { branch: pick(branches, 'chi nhánh', CODE.branch, named), bank: pick(banks, 'ngân hàng', CODE.other, (x) => `${String(x.bankName ?? '')} ${String(x.accountNo ?? '')}`),
    reason_payment: reason('payment', 'lý do chi'), reason_receipt: reason('receipt', 'lý do thu') }, skipped };
}

interface Asked { transfer_ref: string; version: number; confirmed: boolean }
/** Phiếu mà bản hiện hành đã ở Kế toán. Phiếu vừa sửa mà bản mới chưa tới thì chưa hỏi: xác nhận đang có là của bản cũ. */
const askable = async (tx: Tx, t: string): Promise<Asked[]> => (await sql<Asked>`SELECT c.transfer_ref, c.version, c.confirmed_at IS NOT NULL AS confirmed FROM kiot_quy_chuyen c
  JOIN LATERAL (SELECT d.source_version, d.status FROM kiot_accounting_delivery d WHERE d.tenant_id = c.tenant_id AND d.doc_ref = c.transfer_ref ORDER BY d.version DESC LIMIT 1) d ON true
  WHERE c.tenant_id = ${t}::bigint AND d.status = 'posted' AND d.source_version = c.version AND (c.confirmed_at IS NULL OR c.transfer_date >= current_date - ${CONFIRMED_RECHECK_DAYS}::int)
  ORDER BY c.id`.execute(tx)).rows;

export interface PullResult { catalog: boolean; confirmed: number; unconfirmed: number; errors: string[] }

async function pullInTenant(t: string, makeReader: ReaderFactory): Promise<PullResult> {
  const out: PullResult = { catalog: false, confirmed: 0, unconfirmed: 0, errors: [] };
  const plan = await inTx(async (tx) => {
    const shop = await shopConnection(tx, t), apiKey = shop?.ready ? await readApiKey(tx, t) : null;
    if (!shop || !apiKey) return null;
    const due = (await sql<{ due: boolean }>`SELECT coalesce(max(updated_at) < clock_timestamp() - make_interval(mins => ${CATALOG_EVERY_MIN}), true) AS due FROM kiot_ke_toan_danh_muc WHERE tenant_id = ${t}::bigint`.execute(tx)).rows[0]!.due;
    return { reader: makeReader({ baseUrl: shop.base_url, apiKey }), due, asked: await askable(tx, t) };
  });
  if (!plan) return out;
  // Kế toán không trả lời hoặc khoá thiếu quyền: để nguyên số đang có, lượt sau hỏi lại; tự kiểm nêu lý do
  const ask = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { if (!(e instanceof KetoanApiError)) throw e; out.errors.push(`${e.code}: ${e.message}`); } };

  if (plan.due) await ask(async () => {
    const { catalog } = await readCatalog(plan.reader);
    await inTx((tx) => saveCatalog(tx, t, SYSTEM, catalog));
    out.catalog = true;
  });
  for (let i = 0; i < plan.asked.length; i += KEYS_PER_CALL) await ask(async () => {
    const part = plan.asked.slice(i, i + KEYS_PER_CALL);
    const rows = await plan.reader.list(`/api/v1/documents/receipt-confirmations?docKeys=${encodeURIComponent(part.map((p) => p.transfer_ref).join(','))}`);
    const got = new Map(rows.filter((x) => x.valid === true).map((x) => [String(x.docKey), x]));
    for (const p of part) {
      const c = got.get(p.transfer_ref);
      if (Boolean(c) === p.confirmed) continue;
      const at = new Date(String(c?.confirmedAt ?? ''));
      const done = await inTx((tx) => setConfirmation(tx, t, SYSTEM, { transfer_ref: p.transfer_ref, version: p.version, valid: Boolean(c),
        confirmed_by: String(c?.confirmedBy ?? '').slice(0, 200) || 'Kế toán', confirmed_at: (Number.isNaN(at.getTime()) ? new Date() : at).toISOString() },
      async (type, data) => { await emitEvent(tx as never, { tenantId: t, type, source: 'kiot', subject: p.transfer_ref, actor: { kind: 'system', id: SYSTEM }, data }); }));
      if (done === 'done') out[c ? 'confirmed' : 'unconfirmed']++; // 'stale' = phiếu vừa được sửa trong lúc hỏi
    }
  });
  await ask(() => keoTonHoaDon(t, inTx, plan.reader)); // L4-TON-Z — chi nhánh nào bật mới hỏi
  return out;
}

export function pullShop(tenantId: string, makeReader: ReaderFactory = httpReader): Promise<PullResult> {
  const siteId = currentRequest()?.siteId, id = `kiot-keo-${tenantId}-${Date.now()}`;
  return withRequestContext({ requestId: id, correlationId: id, tenantId, ...(siteId ? { siteId } : {}) }, () => pullInTenant(tenantId, makeReader));
}

/** Vòng nền của runner lõi (server.ts › loops), mỗi phút. Cửa hàng này hỏng không chặn cửa hàng khác. */
export const accountingPullLoop = {
  name: 'kiot.accounting-pull',
  everyMs: 60_000,
  run: (onSiteError: (siteId: string, err: unknown) => void): Promise<void> => eachSite(async () => {
    // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tìm cửa hàng đã nối, đang mở
    const shops = await acrossShops(DUE_WORK, async (tx) => (await sql<{ id: string }>`SELECT tenant_id::text AS id FROM kiot_accounting_shop
      WHERE enabled AND paused_at IS NULL AND (open_until IS NULL OR open_until <= clock_timestamp()) ORDER BY tenant_id`.execute(tx)).rows);
    const errors: unknown[] = [];
    for (let i = 0; i < shops.length; i += 5) await Promise.all(shops.slice(i, i + 5).map((s) => pullShop(s.id).catch((e: unknown) => { errors.push(e); })));
    if (errors.length) throw errors[0];
  }, onSiteError),
};
