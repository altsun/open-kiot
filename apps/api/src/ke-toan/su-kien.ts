// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:33 AM Johnny Chu - Chu Hoàng Anh] P4-2 — nhận sự kiện bán / trả từ outbox của lõi (chạy sau khi đơn đã chốt) và xếp vào hàng đợi giao. Không gọi mạng ở đây.
import { sql } from 'kysely';
import { defineSubscriber, registerSubscribers, type EventEnvelope, type SubscriberContext } from '@bizcity/platform/core/events';
import type { Tx } from '../ban-hang/nap.js';
import { enqueue } from './hang-doi.js';
import { withdraw } from './huy.js';
import { onStockTransfer } from './chuyen-kho.js';
import { onStockCounted, onStockIssue } from './dieu-chinh-kho.js';
import { contentChanged, enqueueVersion } from './ban-ke-tiep.js';
import { receiptChanged } from './doi-hinh-thuc.js';
import { shopConnection } from './ket-noi.js';
import { onShiftClosed } from './lech-ket.js';
import { RECEIPT_PREFIX } from './nap-chung-tu.js';
import { enqueueShip, shipRefs } from './tien-ship.js';

const CONSUMER = 'kiot.accounting-queue';

/** Chứng từ mà chứng từ này dựa vào (đơn gốc của phiếu trả, phiếu trả được đối trừ) có đang đi sổ không. Chưa xếp hàng (đang chờ, hoặc hỏng hẳn chờ người phát lại) ⇒ ném để outbox giao lại sau. */
async function followed(tx: Tx, tenantId: string, ref: string): Promise<'post' | 'hold' | 'absent'> {
  const { rows } = await sql<{ ledger: 'post' | 'hold' }>`SELECT ledger FROM kiot_accounting_delivery WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${ref} ORDER BY version DESC LIMIT 1`.execute(tx);
  if (rows[0]) return rows[0].ledger;
  const waiting = await sql`SELECT 1 FROM event_deliveries d JOIN event_outbox o ON o.id = d.event_id
    WHERE d.consumer = ${CONSUMER} AND d.status IN ('pending', 'dead') AND o.tenant_id = ${tenantId}::bigint AND o.subject = ${ref}`.execute(tx);
  if (waiting.rows.length) throw new Error(`Chứng từ ${ref} chưa vào hàng đợi — chờ lượt sau`);
  return 'absent';
}

/** Phiếu trả của đơn đổi hàng (0211); đơn thường ⇒ null. */
async function exchangeReturnOf(tx: Tx, tenantId: string, saleRef: string): Promise<string | null> {
  const { rows } = await sql<{ doc_ref: string }>`SELECT r.doc_ref FROM kiot_sale s JOIN kiot_return r ON r.id = s.exchange_return_id AND r.tenant_id = s.tenant_id
    WHERE s.tenant_id = ${tenantId}::bigint AND s.doc_ref = ${saleRef} AND s.offset_total > 0`.execute(tx);
  return rows[0]?.doc_ref ?? null;
}

const vnDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));

// [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] P4-2 — đơn chờ tiền QR (cho-tien.ts): tiền về ⇒ phiếu thu dựa vào phiếu bán; huỷ ⇒ rút phiếu bán. Sự kiện bán chưa xử lý xong ⇒ followed ném, outbox giao lại sau.
async function onTransfer(tx: Tx, t: string, d: { doc_ref: string; version: number; received_at: string }): Promise<void> {
  const f = await followed(tx, t, d.doc_ref);
  await enqueue(tx, t, { docRef: d.doc_ref.replace('kiot.sale:', RECEIPT_PREFIX), docType: 'customer_payment', version: 1, sourceVersion: d.version, businessDate: vnDate(d.received_at), dependsOn: [d.doc_ref],
    ledger: f === 'post' ? 'post' : 'hold', ...(f === 'post' ? {} : { code: f === 'hold' ? 'ORIGINAL_ON_HOLD' : 'ORIGINAL_NOT_IN_LEDGER' }) });
}

// [2026-12-27 04:07 PM Johnny Chu - Chu Hoàng Anh] P4-3TN — phiếu thu nợ (thu-no.ts) trừ vào từng đơn, nên chỉ đi sau khi mọi đơn đó đã ở Kế toán. Không đơn nào ở Kế toán ⇒ giữ (khoản nợ không nằm trong sổ đó).
//   Có đơn có đơn không ⇒ chặn chờ người: gửi cả phiếu thì phần của đơn vắng mặt trừ nhầm vào công nợ khác của khách.
interface DebtCollected { doc_ref: string; receipt_no: string; version: number; business_date: string; ledger?: string; allocations: { sale_id: string }[] }
async function onDebtCollected(tx: Tx, t: string, d: DebtCollected): Promise<void> {
  const sales = d.allocations.map((a) => a.sale_id), at = [];
  for (const ref of sales) at.push(await followed(tx, t, ref));
  const posted = at.filter((x) => x === 'post').length;
  await enqueue(tx, t, { docRef: d.doc_ref, docNo: d.receipt_no, docType: 'customer_payment', version: 1, sourceVersion: d.version, businessDate: d.business_date, dependsOn: sales,
    ...(d.ledger !== 'post' ? { ledger: 'hold', code: 'CUTOVER_NO_POST' }
      : posted === 0 ? { ledger: 'hold', code: at.includes('hold') ? 'ORIGINAL_ON_HOLD' : 'ORIGINAL_NOT_IN_LEDGER' }
        : posted < at.length ? { ledger: 'post', blocked: true, code: 'DEBT_SALE_NOT_IN_LEDGER' } : { ledger: 'post' }) });
}

async function onDocument(ctx: SubscriberContext, e: EventEnvelope): Promise<void> {
  const tx = ctx.tx as unknown as Tx;
  if (e.type === 'kiot.sale.voided') { // không cần đang nối: đơn có thể đã gửi từ trước lúc ngắt
    const v = e.data as { doc_ref: string; reason?: string };
    if ((await followed(tx, ctx.tenantId, v.doc_ref)) === 'absent') return;
    // [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — khách nhận lại cả tiền ship (open-ketoan modules/pos/api/actions/order-cancel.ts:39)
    for (const ref of [v.doc_ref, ...await shipRefs(tx, ctx.tenantId, v.doc_ref)]) await withdraw(tx, ctx.tenantId, ref, v.reason || 'Huỷ đơn chờ thanh toán');
    return;
  }
  // [2026-12-27 02:58 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — dòng chuyển sang bill Z sau khi bán: Kế toán phải nhận bản kế tiếp có mã dòng đó
  if (e.type === 'kiot.sale.line-moved-to-z') { await contentChanged(tx, ctx.tenantId, (e.data as { doc_ref: string }).doc_ref); return; }
  // [2026-12-27 04:24 PM Johnny Chu - Chu Hoàng Anh] P4-3HT — sửa hình thức của khoản đã thu; không cần đang nối, như dòng bill Z ở trên
  if (e.type === 'kiot.debt.payment-method-changed') return receiptChanged(tx, ctx.tenantId, (e.data as { doc_ref: string }).doc_ref);
  if (e.type === 'kiot.sale.payment-method-changed') {
    const c = e.data as { doc_ref: string; origin_id: string };
    const qr = (await sql`SELECT 1 FROM kiot_sale WHERE tenant_id = ${ctx.tenantId}::bigint AND doc_ref = ${c.doc_ref} AND qr_collection_id = ${c.origin_id} AND qr_total > 0`.execute(tx)).rows.length > 0; // phần QR về sau là phiếu thu riêng
    if (qr) return receiptChanged(tx, ctx.tenantId, c.doc_ref.replace('kiot.sale:', RECEIPT_PREFIX));
    await contentChanged(tx, ctx.tenantId, c.doc_ref);
    return;
  }
  const connected = Boolean((await shopConnection(tx, ctx.tenantId))?.enabled);
  if (e.type.startsWith('kiot.transfer.')) return onStockTransfer(tx, ctx.tenantId, e as never, connected);
  if (e.type.startsWith('kiot.stock-issue.')) return onStockIssue(tx, ctx.tenantId, e as never, connected);
  if (!connected) return; // cửa hàng chạy một mình: đơn giữ not_configured
  const d = e.data as { doc_ref: string; version: number; business_date: string; ledger?: string; sale_doc_ref?: string };
  if (e.type === 'kiot.sale.transfer-received') return onTransfer(tx, ctx.tenantId, e.data as never);
  if (e.type === 'kiot.stock.counted') return onStockCounted(tx, ctx.tenantId, (e.data as unknown as { count_id: string }).count_id);
  if (e.type === 'kiot.shift.closed') return onShiftClosed(tx, ctx.tenantId, (e.data as unknown as { ca_id: string }).ca_id);
  if (e.type === 'kiot.debt.collected') return onDebtCollected(tx, ctx.tenantId, e.data as never);
  if (e.type === 'kiot.cash-transfer.sent') { // [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — phiếu chuyển tiền: mỗi lần sửa là một phiên bản
    const p = e.data as { transfer_ref: string; transfer_no: string; version: number; transfer_date: string; ledger?: string };
    await enqueueVersion(tx, ctx.tenantId, { docRef: p.transfer_ref, docNo: p.transfer_no, docType: 'cash_transfer', sourceVersion: p.version, businessDate: p.transfer_date,
      ...(p.ledger === 'post' ? { ledger: 'post' } : { ledger: 'hold', code: 'CUTOVER_NO_POST' }) });
    return;
  }
  const base = { docRef: d.doc_ref, version: d.version, businessDate: d.business_date };
  if (e.type === 'kiot.return.created') {
    const saleRef = String(d.sale_doc_ref);
    // đơn gốc không gửi sổ (hoặc bán trước khi nối Kế toán) thì phiếu trả cũng không
    const f = await followed(tx, ctx.tenantId, saleRef);
    await enqueue(tx, ctx.tenantId, { ...base, docType: 'sale_return', dependsOn: [saleRef], ledger: f === 'post' ? 'post' : 'hold',
      ...(f === 'post' ? {} : { code: f === 'hold' ? 'ORIGINAL_ON_HOLD' : 'ORIGINAL_NOT_IN_LEDGER' }) });
    return;
  }
  // thiếu cờ ledger ⇒ giữ lại: chỉ gửi khi lúc bán đã quyết là Kiot ghi sổ
  const ship = { sourceVersion: d.version, businessDate: d.business_date };
  if (d.ledger !== 'post') {
    await enqueue(tx, ctx.tenantId, { ...base, docType: 'sale', ledger: 'hold', code: 'CUTOVER_NO_POST' });
    return enqueueShip(tx, ctx.tenantId, d.doc_ref, { ...ship, ledger: 'hold', code: 'CUTOVER_NO_POST' });
  }
  const ret = await exchangeReturnOf(tx, ctx.tenantId, d.doc_ref);
  // đơn đổi phải ghi sổ nhưng phiếu trả nó đối trừ không ở Kế toán (đơn gốc bán trước khi nối): chờ người xử lý, không gửi thiếu đối trừ
  const orphan = ret !== null && (await followed(tx, ctx.tenantId, ret)) !== 'post';
  await enqueue(tx, ctx.tenantId, { ...base, docType: 'sale', ledger: 'post', dependsOn: ret ? [ret] : [], ...(orphan ? { blocked: true, code: 'OFFSET_NOT_IN_LEDGER' } : {}) });
  await enqueueShip(tx, ctx.tenantId, d.doc_ref, { ...ship, ledger: 'post' });
}

const accountingQueue = defineSubscriber({ id: CONSUMER, module: 'kiot', on: ['kiot.sale.confirmed', 'kiot.sale.transfer-received', 'kiot.sale.voided', 'kiot.sale.line-moved-to-z', 'kiot.return.created', 'kiot.cash-transfer.sent', 'kiot.debt.collected', 'kiot.sale.payment-method-changed', 'kiot.debt.payment-method-changed',
  'kiot.stock-issue.posted', 'kiot.stock-issue.cancelled', 'kiot.stock.counted', 'kiot.shift.closed',
  'kiot.transfer.shipped', 'kiot.transfer.unshipped', 'kiot.transfer.received', 'kiot.transfer.unreceived', 'kiot.transfer.settled', 'kiot.transfer.rejected', 'kiot.transfer.cancelled'], handle: onDocument });
export const registerAccountingEvents = (): void => registerSubscribers([accountingQueue]);
