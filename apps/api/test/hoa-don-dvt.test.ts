// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:28 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CA — hoá đơn khai theo ĐVT bán; đổi hàng: hoá đơn điều chỉnh hỏng không kéo theo hàng, tiền hay hoá đơn của đơn mới. Nhà cung cấp GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_740_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let sua = '', kho = '';
const Q = 'DVT1', MUA = { tax_code: '0101243150', name: 'Công ty Mẫu', address: '1 phố Mẫu' };
const xuat = (id: string) => k.ok(k.goi('ql', 'POST', `/kiot/hoa-don/don/${id}/phat-hanh`, { buyer: MUA }));
const gui = (no: string) => k.ok(k.goi('ql', 'POST', `/kiot/hoa-don/tra/${no}/phat-hanh`, {}));
const don = (id: string) => k.ok(k.goi('ql', 'GET', `/kiot/hoa-don/don/${id}`)) as Promise<Row>, phieu = (no: string) => k.ok(k.goi('ql', 'GET', `/kiot/hoa-don/tra/${no}`)) as Promise<Row>;

beforeAll(async () => {
  k = await khung('kiotdvt', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:tra-hang-hoa-don'] } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  kho = `KDV${k.RUN}`.slice(0, 20);
  await k.quay(A, Q, kho, 'CN1');
  sua = await k.hang('ql', `SUA${k.RUN}`, kho, '200', [{ unit: 'Vỉ_4', ratio: 4 }]);
  await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: sua, unit: 'Vỉ_4', kho: '', gia: '380000' }));
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterAll(() => k?.dong());

describe('P5-HDDT-CA hoá đơn theo ĐVT bán', () => {
  it('bán 3 Vỉ_4 có giảm giá: xem trước, số gửi nhà cung cấp và phiếu điều chỉnh đều theo Vỉ_4; đơn giá là tiền sau giảm chia số Vỉ_4', async () => {
    const s = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: sua, unit: 'Vỉ_4', qty: '3', discount_gross: '60000', manual_reason: 'Khách quen' }], payments: [{ method: 'TM', amount: '1080000' }] })) as Row;
    expect(await pgq('SELECT unit_ratio::int AS ratio, qty_base::int AS base FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id WHERE s.doc_ref = $1', [s.sale_id])).toEqual([{ ratio: 4, base: 12 }]);
    const dong = { unit: 'Vỉ_4', qty: '3', unit_price: '333333.33', net: '1000000', tax: '80000', gross: '1080000' }; // 1.080.000 / 3 / 1,08
    expect((await don(s.sale_id)).lines).toMatchObject([dong]);
    await xuat(s.sale_id); await HD.issueDue(String(A));
    const [r] = await pgq('SELECT g.request FROM kiot_einvoice_gia_lap g JOIN kiot_einvoice e ON e.txn_id = g.txn_id JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [s.sale_id]);
    expect((r!.request as Row).lines).toMatchObject([dong]);
    const t = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi ý', refund_method: 'TM' })) as Row;
    expect((await phieu(t.return_no)).lines).toMatchObject([{ unit: 'Vỉ_4', qty: '1', gross: '360000' }]);
  });
});

describe('P5-HDDT-CA thuế đi sau hàng và tiền', () => {
  it('đổi hàng: hoá đơn điều chỉnh bị từ chối thì hàng, tiền giữ nguyên, hoá đơn của đơn mới vẫn xong; gửi lại sau được', async () => {
    const s = await k.ban('ql', Q, sua, [{ method: 'TM', amount: '200000' }], '2') as Row;
    await xuat(s.sale_id); await HD.issueDue(String(A));
    const x = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: '1' }] },
      order: { lines: [{ line_key: '1', item_id: sua, qty: '2' }], payments: [{ method: 'TM', amount: '100000' }] } })) as Row;
    const no = x.return.return_no as string, moi = x.sale.sale_id as string, goc = NCC.simulatedProvider(String(A));
    const so = () => pgq(`SELECT (SELECT jsonb_agg(jsonb_build_array(m.kho, m.qty_base::text) ORDER BY m.id) FROM kiot_stock_move m WHERE m.tenant_id = $1) AS hang, (SELECT total::text FROM kiot_return WHERE tenant_id = $1 AND return_no = $2) AS tra, (SELECT jsonb_agg(p.amount::text ORDER BY p.id) FROM kiot_sale_payment p WHERE p.tenant_id = $1) AS tien`, [A, no]);
    const truoc = await so();
    await gui(no); await xuat(moi);
    await HD.issueDue(String(A), () => ({ ...goc, issue: async (r) => { if (r.adjusts) throw new NCC.InvoiceRejected('E1', 'Từ chối điều chỉnh'); return goc.issue(r); } }));
    expect([(await phieu(no)).state, (await don(moi)).state]).toEqual(['issue_error', 'done']);
    expect(await so()).toEqual(truoc);
    await gui(no); await HD.issueDue(String(A));
    expect((await phieu(no)).state).toBe('done');
  });
});
