// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — lấy tồn có hoá đơn và phần Z của từng kho từ Kế toán: GET /api/v1/m/pos/stock (open-ketoan@e387cf7f4:modules/pos/api/actions/stock-get.ts). Chỉ đọc bên Kế toán.
//   Số Kế toán trả là số đã ghi lúc trả lời. Phiếu Kế toán CHẮC chưa ghi thì bỏ khỏi tồn Kiot khi tính độ lệch; phiếu không chắc thì mặt hàng của nó giữ số lần trước, tới khi hết hạn.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { mayPost } from '../ke-toan/duoc-ghi.js';
import type { AccountingPort, DocumentKey, LedgerReader } from '../ke-toan/port.js';
import { khoQua } from '../kho-qua/kho.js';
import { ghiSo } from './ghi-so.js';

type InTx = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
type Reader = LedgerReader & Partial<Pick<AccountingPort, 'status'>>;
const HOI_LAI_GIAY = 240, MA_MOI_LAN = 200, DAI_TOI_DA = 3000, TRA_TOI_DA = 50; // dòng yêu cầu của Nginx mặc định 8 KB; cửa Kế toán nhận 200 mã
export interface Kho { chiNhanh: string; kho: string; /** Kho quà riêng: hỏi scope=gift. */ qua: boolean; /** Kho bán của chi nhánh, để so khi là kho quà. */ ban: string }
interface Ma { item_id: string; sku: string }
export interface SoKeToan { item_id: string; tong: string; z: string }

/** Kho đến lượt hỏi. Chi nhánh bán từ nhiều kho, hoặc chung kho với chi nhánh khác, thì không biết ứng với kho mặc định nào của Kế toán: nêu lý do, không lấy số. */
async function denLuot(tx: Tx, t: string): Promise<Kho[]> {
  const cn = (await sql<{ cn: string; khos: string[]; chung: boolean }>`SELECT b.chi_nhanh AS cn, array_agg(DISTINCT q.kho ORDER BY q.kho) AS khos,
      bool_or(EXISTS (SELECT 1 FROM kiot_quay k WHERE k.tenant_id = q.tenant_id AND k.kho = q.kho AND k.chi_nhanh <> q.chi_nhanh AND k.archived_at IS NULL)) AS chung
    FROM kiot_ton_hoa_don_bat b JOIN kiot_quay q ON q.tenant_id = b.tenant_id AND q.chi_nhanh = b.chi_nhanh AND q.archived_at IS NULL AND q.kho <> ''
   WHERE b.tenant_id = ${t}::bigint AND b.bat GROUP BY 1 ORDER BY 1`.execute(tx)).rows;
  const out: Kho[] = [];
  for (const c of cn) {
    if (!(await mayPost(tx, t, { branch: c.cn }))) continue; // Kế toán chưa nhận sổ từ Kiot thì tồn hai bên không so được
    if (c.khos.length !== 1 || c.chung) { for (const k of c.khos) await ghiLan(tx, t, k, { loi: 'Chi nhánh phải bán từ đúng một kho riêng của mình thì mới so được với Kế toán' }); continue; }
    const ban = c.khos[0]!, qua = await khoQua(tx, t, { kho: ban, chiNhanh: c.cn });
    out.push({ chiNhanh: c.cn, kho: ban, qua: false, ban });
    if (qua.rieng) out.push({ chiNhanh: c.cn, kho: qua.kho, qua: true, ban });
  }
  const moi = new Set((await sql<{ kho: string }>`SELECT kho FROM kiot_ton_hoa_don_lan WHERE tenant_id = ${t}::bigint AND hoi_luc > clock_timestamp() - make_interval(secs => ${HOI_LAI_GIAY})`.execute(tx)).rows.map((r) => r.kho));
  return out.filter((k) => !moi.has(k.kho));
}

export async function ghiLan(tx: Tx, t: string, kho: string, x: { so?: number; chuaRo?: number; loi?: string }): Promise<void> {
  await sql`INSERT INTO kiot_ton_hoa_don_lan (tenant_id, kho, hoi_luc, so_ma, chua_ro, loi) VALUES (${t}::bigint, ${kho}, clock_timestamp(), ${x.so ?? 0}, ${x.chuaRo ?? 0}, ${(x.loi ?? '').slice(0, 300)})
    ON CONFLICT (tenant_id, kho) DO UPDATE SET hoi_luc = excluded.hoi_luc, so_ma = excluded.so_ma, chua_ro = excluded.chua_ro, loi = excluded.loi`.execute(tx);
}

/** Phiếu kho đã gửi mà chưa biết Kế toán ghi chưa: tra trước và sau khi hỏi tồn, hai lần giống nhau thì chắc. */
const chuaChac = async (tx: Tx, t: string): Promise<DocumentKey[]> => (await sql<DocumentKey>`SELECT d.doc_ref AS "docKey", d.version FROM kiot_accounting_delivery d
   WHERE d.tenant_id = ${t}::bigint AND d.status IN ('sending', 'pending', 'accepted_error', 'rejected_retryable', 'unknown_timeout') AND d.ledger = 'post' AND d.sent_count > 0 AND d.version = 1 AND d.cancel_requested_at IS NULL
     AND d.doc_type IN ('sale', 'sale_return', 'transfer', 'stock_adjustment') AND NOT EXISTS (SELECT 1 FROM kiot_accounting_delivery x WHERE x.tenant_id = d.tenant_id AND x.doc_ref = d.doc_ref AND x.version > d.version)
   ORDER BY d.id LIMIT ${TRA_TOI_DA}`.execute(tx)).rows;
type Biet = 'da' | 'chua';
async function tra(r: Reader, keys: readonly DocumentKey[]): Promise<Map<string, Biet>> {
  const got = keys.length && r.status ? await r.status(keys) : new Map(), out = new Map<string, Biet>();
  for (const [k, o] of got) if (o.kind === 'lookup' && o.status !== 'cancelled') out.set(k, o.status === 'posted' ? 'da' : 'chua');
  return out;
}

const chia = (ma: readonly Ma[]): Ma[][] => {
  const out: Ma[][] = [];
  let dai = 0;
  for (const m of ma) {
    const n = encodeURIComponent(m.sku).length + 3;
    if (!out.length || out.at(-1)!.length >= MA_MOI_LAN || dai + n > DAI_TOI_DA) { out.push([]); dai = 0; }
    out.at(-1)!.push(m); dai += n;
  }
  return out;
};
const la = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
async function hoi(r: Reader, k: Kho, ma: readonly Ma[], scope: 'sale' | 'gift'): Promise<SoKeToan[]> {
  const out: SoKeToan[] = [];
  for (const nhom of chia(ma)) {
    const rows = await r.list(`/api/v1/m/pos/stock?skus=${encodeURIComponent(nhom.map((m) => m.sku).join(','))}&branch=${encodeURIComponent(k.chiNhanh)}&scope=${scope}`), got = new Map(rows.map((x) => [String(x.sku), x]));
    for (const m of nhom) {
      const x = got.get(m.sku);
      if (x && la(x.total) && la(x.z)) out.push({ item_id: m.item_id, tong: x.total.toFixed(4), z: Math.max(x.z, 0).toFixed(4) }); // Kế toán bản cũ không trả total, z: không có gì để so
    }
  }
  return out;
}

export async function keoTonHoaDon(t: string, inTx: InTx, r: Reader): Promise<void> {
  for (const k of await inTx((tx) => denLuot(tx, t))) {
    const { ma, luc, keys } = await inTx(async (tx) => ({
      ma: (await sql<Ma>`SELECT b.item_id, i.code AS sku FROM kiot_stock_balance b JOIN cc_items i ON i.tenant_id = b.tenant_id AND i.id = b.item_id
        WHERE b.tenant_id = ${t}::bigint AND b.kho = ${k.kho} AND b.qty_base <> 0 AND position(',' IN i.code) = 0 ORDER BY i.code`.execute(tx)).rows,
      keys: await chuaChac(tx, t), luc: (await sql<{ luc: string }>`SELECT clock_timestamp()::text AS luc`.execute(tx)).rows[0]!.luc }));
    try {
      const truoc = await tra(r, keys), so = await hoi(r, k, ma, k.qua ? 'gift' : 'sale');
      // chi nhánh chưa khai kho quà ở Kế toán thì scope=gift trả đúng số kho bán: số đó không phải của kho quà
      const ban = k.qua ? new Map((await hoi(r, k, ma, 'sale')).map((x) => [x.item_id, x])) : null;
      if (ban && so.length && so.every((x) => { const b = ban.get(x.item_id); return b?.tong === x.tong && b.z === x.z; })) {
        await inTx((tx) => ghiLan(tx, t, k.kho, { loi: 'Kế toán chưa khai kho quà của chi nhánh này' }));
        continue;
      }
      const sau = await tra(r, keys), chac = [...truoc].filter(([ref, v]) => sau.get(ref) === v);
      await inTx(async (tx) => {
        const n = await ghiSo(tx, t, k.kho, luc, so, { da: chac.filter(([, v]) => v === 'da').map(([ref]) => ref), chua: chac.filter(([, v]) => v === 'chua').map(([ref]) => ref) });
        await ghiLan(tx, t, k.kho, { so: n, chuaRo: so.length - n });
      });
    } catch (e) {
      await inTx((tx) => ghiLan(tx, t, k.kho, { loi: e instanceof Error ? e.message : String(e) })); // giữ số cũ tới khi hết hạn
      throw e;
    }
  }
}
