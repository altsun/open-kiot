// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:32 AM Johnny Chu - Chu Hoàng Anh] L2-HOAN-Z — trả hàng của bill Z không sinh hoá đơn điều chỉnh (POS-RULE-126). Nhà cung cấp hoá đơn GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 2_020_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, HD: typeof import('../src/hoa-don/gui.js'), Q = '', AO = '', QUA = '';
const ban = (lines: object[], amount: string): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount }] }));
const Z = (line_key: string, qty: string) => ({ line_key, item_id: QUA, qty, is_gift: true, bill_z: true, manual_reason: 'Quà khai trương' });
const tra = (s: Row, lines: object[]): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines, reason: 'Khách đổi ý', refund_method: 'TM' }));
const xem = (r: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/hoa-don/tra/${r.return_no}`));
const gui = async (r: Row) => { const x = await k.goi('ql', 'POST', `/kiot/hoa-don/tra/${r.return_no}/phat-hanh`, {}); return [x.statusCode, x.json().error?.details?.state ?? x.json().data?.state]; };
const soTo = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_einvoice WHERE tenant_id = $1 AND return_id IS NOT NULL', [A]))[0]!.n;

beforeAll(async () => {
  k = await khung('kiothz', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  HD = await import('../src/hoa-don/gui.js');
  Q = `HZ${k.RUN}`;
  await k.quay(A, Q, `KZ${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AZ${k.RUN}`, `KZ${k.RUN}`, '100'); QUA = await k.hang('ql', `QZ${k.RUN}`, `KZ${k.RUN}`, '100'); // cả hai mã đều gửi thuế, quà vào bill Z do dấu của dòng
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterAll(() => k?.dong());

describe('L2-HOAN-Z trả hàng của bill Z', () => {
  it('trả riêng quà bill Z: không cần điều chỉnh, bấm gửi bị từ chối và không có tờ nào; trả cùng hàng chính thì chỉ điều chỉnh hàng chính', async () => {
    const s = await ban([{ line_key: '1', item_id: AO, qty: '2' }, Z('2', '3')], '200000');
    await k.ok(k.goi('ql', 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { name: 'Chị Hoa' } })); await HD.issueDue(String(A));
    const [goc] = await pgq('SELECT lines FROM kiot_einvoice WHERE tenant_id = $1 AND return_id IS NULL', [A]);
    expect((goc!.lines as Row[]).map((l) => l.line_key)).toEqual(['1']); // hoá đơn gốc không có quà bill Z
    const quaZ = await tra(s, [{ line_key: '2', qty: '1' }]);
    expect(quaZ.total).toBe('0'); // kho nhận lại hàng, không có tiền hoàn
    expect([await xem(quaZ), await gui(quaZ), await soTo()]).toMatchObject([{ state: 'not_required', can_send: false, lines: [], original: { invoice_no: expect.stringMatching(/./) } }, [409, 'not_required'], 0]);
    const chung = await tra(s, [{ line_key: '1', qty: '1' }, { line_key: '2', qty: '2' }]);
    expect(await xem(chung)).toMatchObject({ state: 'none', lines: [{ line_key: '1', qty: '1' }], totals: { gross: '100000' } });
    expect([await gui(chung), await soTo()]).toEqual([[200, 'queued'], 1]);
  });
});
