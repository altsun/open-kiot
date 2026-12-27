// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — chứng từ có được gửi sổ không, xét ở trạng thái cắt chuyển LÚC GỬI. Chứng từ của quầy xét quầy đó; phiếu của chi nhánh xét như sổ quỹ (quy/nap.ts fundLedger): có quầy nào ghi sổ là được;
//   phiếu kho xét như lúc lập phiếu (chuyen-kho/nap.ts khoLedger): mọi quầy của cả hai kho đều phải ghi sổ.
import { sql } from 'kysely';
import { capabilitiesOf } from '@open-kiot/retail-kernel';
import { cutoverAt } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';

export type LedgerScope = { quayId: string } | { branch: string } | { warehouses: readonly { branch: string | null; kho: string }[] };

const posting = async (tx: Tx, t: string, quayId: string | null) => capabilitiesOf((await cutoverAt(tx as never, t, quayId)).state).post;

export async function mayPost(tx: Tx, tenantId: string, s: LedgerScope): Promise<boolean> {
  if ('warehouses' in s) {
    for (const w of s.warehouses) {
      const ids = w.branch === null ? [] : (await sql<{ id: string }>`SELECT id::text FROM kiot_quay WHERE tenant_id = ${tenantId}::bigint AND (kho = ${w.kho} OR chi_nhanh IN (SELECT g.chi_nhanh FROM kiot_kho_qua g WHERE g.tenant_id = ${tenantId}::bigint AND g.kho = ${w.kho})) AND chi_nhanh = ${w.branch} AND archived_at IS NULL ORDER BY id`.execute(tx)).rows.map((r) => r.id);
      for (const id of ids.length ? ids : [null]) if (!(await posting(tx, tenantId, id))) return false;
    }
    return true;
  }
  const ids: (string | null)[] = 'quayId' in s ? [s.quayId]
    : (await sql<{ id: string }>`SELECT id::text FROM kiot_quay WHERE tenant_id = ${tenantId}::bigint AND chi_nhanh = ${s.branch} AND archived_at IS NULL ORDER BY id`.execute(tx)).rows.map((r) => r.id);
  for (const id of ids.length ? ids : [null]) if (await posting(tx, tenantId, id)) return true;
  return false;
}
