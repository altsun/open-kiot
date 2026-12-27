// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:35 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — hai người cùng quyết một yêu cầu trả hàng: người đến sau phải chờ khoá dòng rồi thấy đã quyết, không ghi đè. API và PostgreSQL thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { testDbUrl } from '../../../tests/csdl-test.js';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_960_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>;
beforeAll(async () => {
  const ql = { tenant: A, role: 'kiot_quan_ly' as const };
  k = await khung('kiotdts', { ql: { ...ql, them: ['kiot:cau-hinh-sua'] }, duyet: ql });
});
afterAll(() => k?.dong());

describe('L2-TRA-DUYET hai người cùng quyết', () => {
  it('người kia vừa từ chối thì lượt duyệt đang chờ bị trả 409, lời từ chối giữ nguyên', async () => {
    const quay = `TS${k.RUN}`, kho = `KS${k.RUN}`;
    await k.quay(A, quay, kho, 'CN1');
    const s = await k.ban('ql', quay, await k.hang('ql', `AS${k.RUN}`, kho, '10'), [{ method: 'TM', amount: '100000' }], '1');
    await pgq('UPDATE kiot_sale SET business_date = $3 WHERE tenant_id = $1 AND sale_no = $2', [A, s.sale_no, day(-10)], true);
    const y: Row = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang/yeu-cau', { quay, sale_no: s.sale_no, reason: 'Khách đi xa mới về', lines: [{ line_key: '1', qty: '1' }] }));
    const kia = new pg.Client({ connectionString: testDbUrl() });
    await kia.connect();
    try {
      await kia.query('BEGIN');
      await kia.query("SELECT set_config('app.tenant_id', $1, true)", [String(A)]);
      const u = await kia.query("UPDATE kiot_yeu_cau_tra SET status = 'rejected', decided_by = 'user:kia', decided_by_name = 'kia', decided_at = now(), decision_note = 'quá lâu' WHERE tenant_id = $1 AND id = $2", [A, y.request_id]);
      expect(u.rowCount).toBe(1);
      const duyet = k.goi('duyet', 'POST', `/kiot/tra-hang/yeu-cau/${y.request_id}/quyet-dinh`, { approve: true, note: '' }).then((r) => r);
      const cho = async () => Number((await pgq("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%kiot_yeu_cau_tra%'"))[0]!.n);
      await expect.poll(cho, { timeout: 10_000 }).toBeGreaterThan(0); // lượt duyệt đang đứng chờ khoá dòng
      await kia.query('COMMIT');
      const r = await duyet;
      expect([r.statusCode, r.json().error?.details?.code]).toEqual([409, 'RETURN_REQUEST_STATE']);
    } finally { await kia.end(); }
    expect((await pgq('SELECT status, decided_by_name FROM kiot_yeu_cau_tra WHERE tenant_id = $1 AND id = $2', [A, y.request_id]))[0]).toEqual({ status: 'rejected', decided_by_name: 'kia' });
  });
});
