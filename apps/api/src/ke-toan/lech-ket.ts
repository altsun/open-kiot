// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 08:53 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET — chênh lệch két khi chốt ca sang Kế toán (NT-BH-014), theo open-ketoan@e387cf7f4:modules/pos/api/domain/shifts.ts:186-213 và actions/shift-close.ts:36-40.
//   Một phiếu kế toán cho mỗi ca lệch: thiếu ⇒ lý do POS-THIEU-KET, thừa ⇒ POS-THUA-KET; tài khoản do Kế toán khai trên lý do. Đếm khớp ⇒ không có phiếu.
//   Khác pos: ca theo quầy nên số phiếu mang mã quầy (pos một chi nhánh một ca); xếp hàng thay vì nộp ngay, chốt ca không chờ Kế toán.
import { sql } from 'kysely';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { CASH_DIFF_KEY, switchOn } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';
import { header, parse } from './chung-tu.js';
import { mayPost } from './duoc-ghi.js';
import { enqueue } from './hang-doi.js';
import { LedgerBlockedError } from './loi.js';
import type { DocumentRequest, LoadedDocument } from './nap-chung-tu.js';
import { exactNumber } from './so.js';

/** `kiot.shift_cash:<id ca>`: ca chỉ chốt một lần nên khoá cố định, gửi lại không ghi trùng. */
export const SHIFT_CASH_PREFIX = 'kiot.shift_cash:';
export const SHORT_REASON = 'POS-THIEU-KET';
export const OVER_REASON = 'POS-THUA-KET';
/** Đối tượng nội bộ của chi nhánh (Kế toán đặt `CN-<mã>`): 1381, 3381 theo dõi theo đối tượng. */
export const branchPartner = (branch: string) => `CN-${branch}`;

interface ShiftCash { quay: string; quay_id: string; branch: string; date: string; hm: string; from: string; cashier: string; expected: string; counted: string; diff: string; transfers: string[] }
async function shiftCash(tx: Tx, t: string, id: string): Promise<ShiftCash | undefined> {
  return (await sql<ShiftCash>`SELECT q.code AS quay, q.id::text AS quay_id, q.chi_nhanh AS branch, to_char(x.closed, 'YYYY-MM-DD') AS date, to_char(x.closed, 'HH24:MI') AS hm,
      to_char(x.opened, CASE WHEN x.opened::date = x.closed::date THEN 'HH24:MI' ELSE 'HH24:MI YYYY-MM-DD' END) AS from, c.opened_by_name AS cashier,
      c.expected_cash::text AS expected, c.counted_cash::text AS counted, c.difference::text AS diff,
      coalesce((SELECT array_agg(m.transfer_no ORDER BY m.id) FROM kiot_quy_chuyen m WHERE m.tenant_id = c.tenant_id AND m.from_code = q.chi_nhanh AND m.from_bank = ''
                 AND m.created_at BETWEEN c.opened_at AND c.closed_at), '{}') AS transfers
    FROM kiot_ca c JOIN kiot_quay q ON q.id = c.quay_id AND q.tenant_id = c.tenant_id
    CROSS JOIN LATERAL (SELECT c.opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS opened, c.closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS closed) x
   WHERE c.tenant_id = ${t}::bigint AND c.id = ${id}::bigint AND c.status = 'closed' AND c.difference <> 0`.execute(tx)).rows[0];
}
const docNo = (s: ShiftCash) => `CA-${s.quay}-${s.date.replaceAll('-', '')}-${s.hm.replace(':', '')}`;
/** 1320000 ⇒ 1.320.000, bỏ dấu âm. */
const money = (v: string) => { const [n, le] = fromScaled(toScaled(v, SCALE.money), SCALE.money).replace('-', '').split('.'); return n!.replace(/\B(?=(\d{3})+$)/g, '.') + (le ? `,${le}` : ''); };

/** Ca vừa chốt: có lệch thì xếp một phiếu. Công tắc tắt ⇒ giữ lại, để đối soát biết vì sao không gửi. */
export async function onShiftClosed(tx: Tx, t: string, id: string): Promise<void> {
  const s = await shiftCash(tx, t, id);
  if (!s) return;
  const why = !(await mayPost(tx, t, { quayId: s.quay_id })) ? 'CUTOVER_NO_POST' : !(await switchOn(tx as never, t, CASH_DIFF_KEY)) ? 'CASH_DIFF_OFF' : '';
  await enqueue(tx, t, { docRef: SHIFT_CASH_PREFIX + id, docNo: docNo(s), docType: 'manual_journal', version: 1, businessDate: s.date, ...(why ? { ledger: 'hold', code: why } : { ledger: 'post' }) });
}

export async function loadShiftCash(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const s = await shiftCash(tx, t, r.docRef.slice(SHIFT_CASH_PREFIX.length));
  if (!s) throw new LedgerBlockedError('MAP_SCHEMA', `Không có ca lệch két ${r.docRef}`, 'docKey');
  // két phải có của ca chưa trừ phiếu chuyển tiền (pos thì trừ: shifts.ts shiftTransfers, NT-BH-123); gửi cả hai là trừ tiền mặt hai lần
  if (s.transfers.length) throw new LedgerBlockedError('SHIFT_CASH_TRANSFER', `Trong ca có phiếu chuyển tiền mặt ${s.transfers.join(', ')}, số lệch két chưa trừ khoản này. Kế toán xem lại rồi nhập tay`.slice(0, 500), 'lines');
  const short = s.diff.startsWith('-'), amount = exactNumber(s.diff.replace('-', ''), 'totals.total');
  return { scope: { quayId: s.quay_id }, openAmount: '0', doc: parse({ docType: 'manual_journal',
    ...header({ docRef: r.docRef, docNo: docNo(s), businessDate: s.date, version: r.version, sourceVersion: r.sourceVersion, branchCode: s.branch }, 'kiot.shift_cash'),
    description: `Chênh lệch két quầy ${s.quay} ca ${s.from}–${s.hm} ngày ${s.date}, thu ngân ${s.cashier || '—'}`,
    lines: [{ lineKey: '1', reasonCode: short ? SHORT_REASON : OVER_REASON, amount, partnerCode: branchPartner(s.branch),
      description: `${short ? 'Thiếu' : 'Thừa'} tiền két ${money(s.diff)}: phải có ${money(s.expected)}, đếm được ${money(s.counted)}` }],
    totals: { total: amount } }) };
}
