// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:57 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — chi tiết phiếu trả cho quản lý: tình trạng và kho từng dòng, tiền đã trả khách, điểm khách còn thiếu; chứng từ gửi Kế toán nêu kho hàng lỗi. API và PostgreSQL thật, Kế toán GIẢ LẬP.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

type Row = Record<string, any>;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
const NAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()), LOI = 'KHOLOI';
const goi = async (method: 'GET' | 'POST' | 'PUT', path: string, body?: object): Promise<Row> => { const r = await env.req(method, `/api/v1/kiot${path}`, A.key, body); expect(r.statusCode, r.body).toBeLessThan(300); return r.json().data; };
const tra = (sale_no: string, lines: object[], them: object = {}) => goi('POST', '/tra-hang', { quay: A.quay, sale_no, refund_method: 'TM', reason: 'Khách đổi ý', lines, ...them });
const phieu = (no: string) => goi('GET', `/tra-hang/phieu/${no}`);
const trongDs = async (no: string): Promise<Row> => (await goi('GET', `/tra-hang?from=${NAY}&to=${NAY}&q=${no}`)).items[0];

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiottql', [1_960_000 + (Date.now() % 9000)], 'CN01');
  A = env.shops[0]!;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_tra_ql_0000000');
  await goi('PUT', '/cai-dat/tra-hang', { branch: 'CN01', tax_code: '', bad_kho: LOI, return_days: null, accept_other: true, reason: 'khai kho hàng lỗi' });
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });

describe('L3-TRA-QL chi tiết phiếu trả', () => {
  it('phiếu nêu tình trạng và kho đã nhận của từng dòng, nơi bán đơn gốc; danh sách kèm số lượng, đơn vị, tình trạng từng món', async () => {
    const s = await A.sell('3', { lines: [{ line_key: '1', item_id: A.item, qty: '2' }, { line_key: '2', item_id: A.item, qty: '1' }] });
    const r = await tra(s.no, [{ line_key: '1', qty: '1', condition: 'bad' }, { line_key: '2', qty: '1' }]);
    const d = await phieu(r.return_no), ban = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1 AND code = $2', [A.tenant, A.quay]))[0]!.kho;
    expect(d.lines.map((l: Row) => [l.line_key, l.condition, l.kho])).toEqual([['1', 'bad', LOI], ['2', 'good', ban]]);
    expect(d).toMatchObject({ branch: 'CN01', sale_branch: 'CN01', items: '2', points_short: '' });
    expect((await trongDs(r.return_no)).goods).toEqual([{ name: 'Nước suối', unit: 'Chai', qty: '1', condition: 'bad' }, { name: 'Nước suối', unit: 'Chai', qty: '1', condition: 'good' }]);
  });

  it('tiền trả khách ghi cùng phiếu, đúng một khoản: trả lần hai chỉ thêm phần của lần đó, hết hàng thì không trả tiền thêm được; đổi hàng là đối trừ, không chi tiền', async () => {
    const s = await A.sell('2'), mot = await phieu((await tra(s.no, [{ line_key: '1', qty: '1' }])).return_no), hai = await phieu((await tra(s.no, [{ line_key: '1', qty: '1' }], { refund_method: 'CK' })).return_no);
    expect([mot, hai].map((x) => [x.refund.paid, x.refund.offset, x.refund_method])).toEqual([['108000', '0', 'TM'], ['108000', '0', 'CK']]);
    expect(mot.refund.collection_id).toMatch(/^kiot:/);
    expect(hai.refund.collection_id).not.toBe(mot.refund.collection_id);
    const them = await env.req('POST', '/api/v1/kiot/tra-hang', A.key, { quay: A.quay, sale_no: s.no, refund_method: 'TM', reason: 'x', lines: [{ line_key: '1', qty: '1' }] });
    expect([them.statusCode, them.json().error.details.code]).toEqual([400, 'RETURN_QTY']);
    const doi = await A.exchange((await A.sell('1')).no, '1', '2'), d = await phieu((await q<{ n: string }>('SELECT return_no AS n FROM kiot_return WHERE doc_ref = $1', [doi.ret]))[0]!.n);
    expect(d).toMatchObject({ refund_method: 'DOI_TRU', refund: { paid: '0', offset: '108000', collection_id: '' } });
    expect(d.exchange_sale_no).not.toBe('');
  });

  it('khách đã tiêu bớt điểm của đơn trả: phiếu nói còn thiếu bao nhiêu điểm; còn đủ thì để trống', async () => {
    const khach = { partner_phone: '0966000001', partner_name: 'Cô Sáu' };
    await goi('POST', '/diem/chuong-trinh', { base_version: 0, settings: { earn: true, redeem: true }, tiers: [{ key: 'moi', name: 'Mới', min_points: 0 }],
      policies: [{ code: 'TIEN', title: 'Tích', kind: 'amount', active: true }, { code: 'PV', title: 'Đổi voucher', kind: 'voucher', active: true, rewards: [{ code: 'V', name: 'Giảm', points: 300, qty: 1, discount_type: 'percent', discount_value: '10', max_discount: '10000', min_order: '0', use_days: 30 }] }] });
    const s = await A.sell('3', khach); // 324 điểm
    await A.sell('1', { ...khach, redeem: ['PV.V'] }); // tiêu 300, thêm 108
    const du = await A.sell('1', { partner_phone: '0966000002', partner_name: 'Cô Bảy' });
    const thieu = (await tra(s.no, [{ line_key: '1', qty: '3' }])).return_no;
    const e = (await q<{ due: string; points: string }>("SELECT meta->>'due' AS due, (-points)::text AS points FROM kiot_point_entry e JOIN kiot_return r ON r.id = e.return_id WHERE e.tenant_id = $1 AND r.return_no = $2", [A.tenant, thieu]))[0]!;
    expect(e.due).toBe('324');
    expect(Number(e.points)).toBeLessThan(324);
    expect([(await phieu(thieu)).points_short, (await trongDs(thieu)).points_short]).toEqual([String(324 - Number(e.points)), String(324 - Number(e.points))]);
    expect((await phieu((await tra(du.no, [{ line_key: '1', qty: '1' }])).return_no)).points_short).toBe('');
  });

  it('chứng từ trả gửi Kế toán: dòng hàng lỗi nêu kho hàng trả lại, dòng nguyên vẹn không nêu kho', async () => {
    const s = await A.sell('3', { lines: [{ line_key: '1', item_id: A.item, qty: '2' }, { line_key: '2', item_id: A.item, qty: '1' }] });
    const r = await tra(s.no, [{ line_key: '1', qty: '1', condition: 'bad' }, { line_key: '2', qty: '1' }]), { deliverShop } = await import('../src/ke-toan/gui.js');
    for (let i = 0; i < 4; i++) { await pump(A.tenant); await skipWait(A.tenant); await deliverShop(A.tenant); }
    const d = (await deliveryOf(A.tenant, r.return_id))!;
    expect(d.status).toBe('posted');
    expect((d.payload as Row).lines.map((l: Row) => [l.lineKey, l.warehouseCode])).toEqual([['1', LOI], ['2', undefined]]);
  });

  it('phiếu trả hàng lỗi lập trước khi dòng trả có cột kho của sổ: chứng từ vẫn nêu kho hàng trả lại', async () => {
    const s = await A.sell('1'), r = await tra(s.no, [{ line_key: '1', qty: '1', condition: 'bad' }]), { deliverShop } = await import('../src/ke-toan/gui.js');
    await q(`BEGIN; SET LOCAL session_replication_role = replica; UPDATE kiot_return_line SET kho_so = '' WHERE return_id = (SELECT id FROM kiot_return WHERE tenant_id = ${A.tenant} AND doc_ref = '${r.return_id}'); COMMIT`); // cột chỉ có từ 0268
    for (let i = 0; i < 4; i++) { await pump(A.tenant); await skipWait(A.tenant); await deliverShop(A.tenant); }
    expect(((await deliveryOf(A.tenant, r.return_id))!.payload as Row).lines.map((l: Row) => l.warehouseCode)).toEqual([LOI]);
  });
});
