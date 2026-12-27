// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — chứng từ có được gửi sổ không, xét ở trạng thái cắt chuyển LÚC GỬI. Chứng từ của quầy xét quầy đó; phiếu của chi nhánh xét như sổ quỹ (quy/nap.ts fundLedger): có quầy nào ghi sổ là được.
import { sql } from 'kysely';
import { capabilitiesOf } from '@open-kiot/retail-kernel';
import { cutoverAt } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';

export type LedgerScope = { quayId: string } | { branch: string };

export async function mayPost(tx: Tx, tenantId: string, s: LedgerScope): Promise<boolean> {
  const ids: (string | null)[] = 'quayId' in s ? [s.quayId]
    : (await sql<{ id: string }>`SELECT id::text FROM kiot_quay WHERE tenant_id = ${tenantId}::bigint AND chi_nhanh = ${s.branch} AND archived_at IS NULL ORDER BY id`.execute(tx)).rows.map((r) => r.id);
  for (const id of ids.length ? ids : [null]) if (capabilitiesOf((await cutoverAt(tx as never, tenantId, id)).state).post) return true;
  return false;
}
