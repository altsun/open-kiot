// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:56 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — khung test đơn lập lúc mất mạng: lấy dải số, báo giá thật rồi dựng thân gửi bù như máy bán.
import { khung, pgq, type Nguoi } from './quy-khung.js';

export type Row = Record<string, any>;
export const P = '/kiot/ban-mat-mang';
export async function khungMatMang(prefix: string, tenant: number, extra: Record<string, Nguoi> = {}) {
  const k = await khung(prefix, { ql: { tenant, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant, role: 'kiot_thu_ngan' }, tn2: { tenant, role: 'kiot_thu_ngan' }, xa: { tenant, role: 'kiot_thu_ngan', branchScope: ['CNX'] }, ...extra });
  const Q = `M1${k.RUN}`;
  let n = 0;
  await k.quay(tenant, Q, 'KM', 'CN01');
  await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [tenant]);
  await k.ok(k.goi('ql', 'PUT', `${P}/cong-tac`, { on: true, reason: 'thử mất mạng' }));
  const range = (body: Row = {}, who = 'tn'): Promise<Row> => k.ok(k.goi(who, 'POST', `${P}/dai-so`, { quay: Q, count: 5, device: 'may-1', ...body }));
  /** Thân gửi bù dựng từ báo giá lúc này: kết quả khớp với máy chủ. */
  const bill = async (r: Row, lines: Row[], o: { promo?: Row; at?: Date; sale_no?: string | null; cart?: Row } = {}): Promise<Row> => {
    const cart = { quay: Q, lines: lines.map((l, i) => ({ line_key: String(i + 1), ...l })), ...(o.promo ? { promo: { auto_select: false, ...o.promo } } : {}), ...o.cart };
    const q = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', cart)), uses: Row[] = [];
    if (q.promo) for (const g of q.promo.gifts) if (g.line_key) uses.push({ line: g.line_key, id: g.program_id });
    const used = new Set(uses.map((u) => u.id)), at = o.at ?? new Date();
    const result = { total: q.totals.total, programs: (q.promo?.applied ?? []).map((a: Row) => ({ program_id: a.program_id, version: a.version, hash: a.hash })),
      lines: q.lines.map((l: Row) => ({ line_key: l.line_key, item_id: l.item_id, unit: l.unit, unit_ratio: String(Number(l.qty_base) / Number(l.qty)), qty: l.qty, unit_price_gross: l.unit_price_gross, discount_gross: l.discount_gross, tax_code: l.tax_code, is_gift: l.is_gift, bill_z: l.bill_z,
        program_ids: l.is_gift ? uses.filter((u) => u.line === l.line_key).map((u) => u.id) : Number(l.discount_gross) > 0 ? (q.promo?.applied ?? []).filter((a: Row) => !used.has(a.program_id)).map((a: Row) => a.program_id) : [] })) };
    const no = o.sale_no === undefined ? r.codes[n % r.codes.length] : o.sale_no;
    return { intent_key: `y-dinh-${k.RUN}-${++n}`, range_id: r.range_id, seq: n, bundle_version: 'v1', created_at: at.toISOString(), sent_at: new Date().toISOString(), sale_no: no, printed_no: no ?? `DP${n}`, cart, result, payments: [{ method: 'TM', amount: q.totals.total }] };
  };
  /** Lùi mốc lịch sử để mặt hàng đã có giá, thuế từ trước giờ lập đơn. */
  const aged = async (...items: string[]) => { for (const table of ['kiot_gia_luu', 'kiot_hang_ban_luu']) await pgq(`UPDATE ${table} SET valid_from = valid_from - interval '300 hours' WHERE tenant_id = $1 AND item_id = ANY($2)`, [tenant, items], true); };
  const send = (body: Row, who = 'tn') => k.goi(who, 'POST', `${P}/don`, body);
  const fail = async (r: ReturnType<typeof send>) => { const x = await r, d = x.json().error?.details; return [x.statusCode, d?.code, d?.queue]; };
  const events = async (saleId: string) => (await pgq(`SELECT count(*)::int AS n FROM event_outbox WHERE subject = $1 AND type = 'kiot.sale.confirmed'`, [saleId]))[0]!.n;
  const stock = async (item: string) => Number((await pgq(`SELECT qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = 'KM'`, [tenant, item]))[0]?.q ?? 0);
  const reasons = (r: Row): string[] => r.reasons.map((x: Row) => x.reason);
  return { k, Q, tenant, aged, range, bill, send, fail, events, stock, reasons };
}
