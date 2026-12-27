// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:24 PM Johnny Chu - Chu Hoàng Anh] P4-3HT — khoản đã thu đổi hoặc chia hình thức (sua-hinh-thuc.ts) thì Kế toán phải theo. Luật chống ghi đôi ở open-ketoan@11cc2b1e0:
//   - chứng từ lên phiên bản mới nhả mã khoản thu cũ của chính nó rồi giữ lại (packages/kernel/src/modules/intake/collection.ts:77) ⇒ phần đầu giữ mã gốc và gửi bản kế tiếp;
//   - mã đang ở chứng từ khác còn bút toán thì bị giữ chờ (collection.ts:86-94) ⇒ phần sau dùng mã ':s<n>' riêng.
//   Đơn bán chở mọi hình thức trong một phiếu. Phiếu thu của Kế toán chỉ có một hình thức nên mỗi phần sau là một phiếu thu riêng, gửi sau phần đầu; phần không còn thì báo huỷ.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { contentChanged, supersede } from './ban-ke-tiep.js';
import { mayPost } from './duoc-ghi.js';
import { enqueue, type NewDelivery } from './hang-doi.js';
import { withdraw } from './huy.js';
import { DEBT_RECEIPT_PREFIX, RECEIPT_PREFIX, pieceRef } from './nap-chung-tu.js';
import type { DeliveryStatus } from './trang-thai.js';

const GONE = 'Khoản thu đã gộp lại hình thức';
interface Current { doc_no: string; quay_id: string; n: number }

/** Các phần đang có hiệu lực của phiếu thu gốc. */
async function pieces(tx: Tx, t: string, ref: string): Promise<Current[]> {
  if (ref.startsWith(DEBT_RECEIPT_PREFIX)) return (await sql<Current>`SELECT receipt_no AS doc_no, quay_id::text, n FROM kiot_debt_receipt_hl WHERE tenant_id = ${t}::bigint AND doc_ref = ${ref} ORDER BY n`.execute(tx)).rows;
  return (await sql<Current>`SELECT s.sale_no AS doc_no, s.quay_id::text, p.n FROM kiot_sale s JOIN kiot_sale_payment_hl p ON p.tenant_id = s.tenant_id AND p.sale_id = s.id AND p.origin_id = s.qr_collection_id
    WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${ref.replace(RECEIPT_PREFIX, 'kiot.sale:')} ORDER BY p.n`.execute(tx)).rows;
}

interface Row { id: string; version: number; source_version: number; status: DeliveryStatus; ledger: 'post' | 'hold'; business_date: string; depends_on: string[]; code: string; cancelling: boolean }
const latest = async (tx: Tx, t: string, ref: string) => (await sql<Row>`SELECT id::text, version, source_version, status, ledger, to_char(business_date, 'YYYY-MM-DD') AS business_date, depends_on, code, cancel_requested_at IS NOT NULL AS cancelling
  FROM kiot_accounting_delivery WHERE tenant_id = ${t}::bigint AND doc_ref = ${ref} ORDER BY version DESC LIMIT 1 FOR UPDATE`.execute(tx)).rows[0];

async function putPiece(tx: Tx, t: string, base: string, head: Row, p: Current, post: boolean): Promise<void> {
  const ref = pieceRef(base, p.n), was = await latest(tx, t, ref);
  if (was && !was.cancelling && was.status !== 'cancelled') { await contentChanged(tx, t, ref); return; }
  const d: NewDelivery = { docRef: ref, docNo: `${p.doc_no}-${p.n}`, docType: 'customer_payment', version: (was?.version ?? 0) + 1, sourceVersion: head.source_version, businessDate: head.business_date, dependsOn: [base, ...head.depends_on], ledger: 'post' };
  // phần sau theo số phận của phiếu gốc: giữ thì giữ, chặn vì đơn vắng mặt thì chặn
  if (head.ledger === 'hold' || !post) { await enqueue(tx, t, { ...d, ledger: 'hold', code: head.ledger === 'hold' ? head.code : 'CUTOVER_NO_POST' }); return; }
  if (head.code === 'DEBT_SALE_NOT_IN_LEDGER') { await enqueue(tx, t, { ...d, blocked: true, code: head.code }); return; }
  if (!was) { await enqueue(tx, t, d); return; }
  // Chia lại sau khi đã gộp. Lời báo huỷ có thể còn đang đi: gửi bản mới lúc này thì lời huỷ tới sau xoá mất nó ⇒ chờ người gửi lại khi đã rõ.
  if (was.cancelling && (was.status === 'unknown_timeout' || was.status === 'sending')) { await enqueue(tx, t, { ...d, blocked: true, code: 'PRIOR_CANCEL_PENDING' }); return; }
  await supersede(tx, was.id, d.version, head.source_version);
}

/** Phiếu thu (thu nợ, hoặc tiền QR về sau) vừa đổi hình thức. Dựng từ bộ hình thức đang có hiệu lực, không từ sự kiện: sự kiện lặp không đổi gì thêm. */
export async function receiptChanged(tx: Tx, t: string, ref: string): Promise<void> {
  const head = await latest(tx, t, ref);
  if (!head) return; // thu trước khi nối Kế toán: không có gì ở sổ để sửa
  const now = await pieces(tx, t, ref);
  const post = await mayPost(tx, t, { quayId: now[0]!.quay_id });
  await contentChanged(tx, t, ref);
  for (const p of now.slice(1)) await putPiece(tx, t, ref, head, p, post);
  if (!post) return; // hệ khác đang ghi sổ: bản ở Kế toán giữ nguyên
  const extra = (await sql<{ doc_ref: string }>`SELECT DISTINCT doc_ref FROM kiot_accounting_delivery WHERE tenant_id = ${t}::bigint AND doc_ref LIKE ${`${ref}:s%`}`.execute(tx)).rows;
  const live = new Set(now.map((p) => pieceRef(ref, p.n)));
  for (const x of extra) if (!live.has(x.doc_ref)) await withdraw(tx, t, x.doc_ref, GONE);
}
