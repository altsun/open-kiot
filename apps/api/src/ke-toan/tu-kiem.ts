// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:23 PM Johnny Chu - Chu Hoàng Anh] P4-4 — tự kiểm kết nối Open Kế toán (ADR-0008 §7): mỗi mục một dòng đạt / cảnh báo / hỏng, kèm cách sửa. Không ghi gì ở hai bên.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import type { AccountingPort } from './port.js';
import { KetoanApiError } from './http.js';
import { LedgerBlockedError } from './loi.js';
import type { ShopConnection } from './ket-noi.js';
import { loadDocument } from './nap-chung-tu.js';
import { queueSummary } from './gui-lai.js';
import { checkCatalogs } from './tu-kiem-danh-muc.js';
import { salesReadable } from '../don-ke-toan/keo.js';

export type Level = 'ok' | 'warn' | 'fail';
export interface CheckLine { code: string; level: Level; message: string }
const SAMPLE = 5;
const QUEUE_WARN_S = 15 * 60;
const CLOCK_WARN_MS = 60_000;

const reason = (e: unknown): string => { if (e instanceof KetoanApiError || e instanceof LedgerBlockedError) return `${e.code}: ${e.message}`; throw e; };

export async function selfCheck(tx: Tx, tenantId: string, shop: ShopConnection, port: AccountingPort, today: string): Promise<CheckLine[]> {
  const out: CheckLine[] = [];
  const add = (code: string, level: Level, message: string) => { out.push({ code, level, message }); };

  if (shop.paused_at) add('PAUSED', 'fail', `Đang tạm dừng gửi: ${shop.pause_reason}`);
  else if (!shop.ready) add('BREAKER_OPEN', 'warn', 'Kế toán vừa lỗi liên tiếp, đang tạm nghỉ rồi tự thử lại');
  else add('SENDING', 'ok', 'Đang được phép gửi');

  let reachable = false;
  try {
    const t = await port.tenantInfo();
    reachable = true;
    if (t.code !== shop.remote_tenant) add('TENANT', 'fail', `Khoá API thuộc đơn vị "${t.code}", cấu hình ghi "${shop.remote_tenant}"`);
    else add('TENANT', 'ok', `Đúng đơn vị ${t.code}`);
    if (t.serverTime) {
      const off = Math.abs(Date.now() - t.serverTime.getTime());
      add('CLOCK', off > CLOCK_WARN_MS ? 'warn' : 'ok', off > CLOCK_WARN_MS ? `Giờ hai máy lệch ${Math.round(off / 1000)} giây` : 'Giờ hai máy khớp');
    }
  } catch (e) { add('TENANT', 'fail', reason(e)); }

  if (reachable) {
    try { await port.day(today); add('READ_DOCUMENTS', 'ok', 'Khoá đọc được danh sách chứng từ'); } catch (e) { add('READ_DOCUMENTS', 'fail', `Không tra được trạng thái (khoá cần documents:read): ${reason(e)}`); }
  }

  const noBranch = (await sql<{ code: string }>`SELECT code FROM kiot_quay WHERE tenant_id = ${tenantId}::bigint AND archived_at IS NULL AND btrim(coalesce(chi_nhanh, '')) = '' ORDER BY code`.execute(tx)).rows;
  add('BRANCH', noBranch.length ? 'fail' : 'ok', noBranch.length ? `Quầy chưa khai chi nhánh Kế toán: ${noBranch.map((r) => r.code).join(', ')}` : 'Mọi quầy đã khai chi nhánh');
  if (reachable) out.push(...await checkCatalogs(tx, tenantId, port));
  if (reachable) { // [2026-12-28 09:00 AM Johnny Chu - Chu Hoàng Anh] L2-QUYEN-PB — chỉ để xem ở màn Đơn hàng, không chặn gửi chứng từ nên là cảnh báo
    const why = await salesReadable(port);
    add('READ_SALES', why ? 'warn' : 'ok', why ? `Màn Đơn hàng không hiện được phiếu bán do kế toán lập: ${why}` : 'Khoá đọc được phiếu bán do kế toán lập');
  }

  if (reachable) {
    const sample = (await sql<{ doc_ref: string }>`SELECT doc_ref FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND sale_status <> 'voided' ORDER BY kiot_sale.id DESC LIMIT ${SAMPLE}`.execute(tx)).rows;
    const bad: string[] = [];
    for (const s of sample) {
      try {
        const r = await port.preflight((await loadDocument(tx, tenantId, { docRef: s.doc_ref, docType: 'sale', version: 1, sourceVersion: 1 })).doc);
        const f = r.findings.find((x) => x.blocking);
        if (f) bad.push(`${s.doc_ref}: ${f.code} ${f.message}`);
      } catch (e) { bad.push(`${s.doc_ref}: ${reason(e)}`); }
    }
    add('PREFLIGHT', bad.length ? 'fail' : sample.length ? 'ok' : 'warn', bad.length ? bad.join(' | ').slice(0, 1000) : sample.length ? `${sample.length} đơn gần nhất Kế toán nhận được` : 'Chưa có đơn nào để thử');
  }

  const q = await queueSummary(tx, tenantId);
  add('QUEUE_AGE', q.oldest_waiting_seconds > QUEUE_WARN_S ? 'warn' : 'ok', q.waiting ? `${q.waiting} chứng từ chờ gửi, cũ nhất ${Math.round(q.oldest_waiting_seconds / 60)} phút` : 'Không có chứng từ chờ gửi');
  add('QUEUE_BLOCKED', q.attention ? 'warn' : 'ok', q.attention ? `${q.attention} chứng từ cần người xử lý` : 'Không có chứng từ bị chặn');
  if (q.pending_over_24h) add('PENDING_24H', 'warn', `${q.pending_over_24h} chứng từ chờ duyệt ở Kế toán quá 24 giờ`);

  // sự kiện bán chưa được nhận quá lâu ⇒ bộ giao sự kiện của Kiot không chạy
  const stuck = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM event_deliveries d JOIN event_outbox o ON o.id = d.event_id
    WHERE d.consumer = 'kiot.accounting-queue' AND o.tenant_id = ${tenantId}::bigint AND d.status IN ('pending', 'dead') AND d.next_at < now() - interval '15 minutes'`.execute(tx)).rows[0]?.n ?? 0;
  add('EVENTS', stuck ? 'fail' : 'ok', stuck ? `${stuck} đơn chưa vào hàng đợi gửi` : 'Mọi đơn đã vào hàng đợi');
  return out;
}
