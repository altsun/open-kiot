// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:01 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — phiếu bán lẻ kế toán lập (BH10): kéo về, lọc, chi nhánh, bỏ duyệt, đổi nơi nối, lỗi. PostgreSQL và HTTP thật, đầu Kế toán GIẢ; khuôn phiếu theo open-ketoan@e387cf7f4:modules/phieu-ban/api/store.ts:22.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, q } from './gia-lap/cua-hang.js';
import { day, khung } from './quy-khung.js';

const ID = 1_970_000 + (Date.now() % 9000), T = String(ID), PATH = '/api/v1/m/phieu-ban/docs', PHONE = '0900000777';
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, other: FakeKetoan, pull: typeof import('../src/don-ke-toan/keo.js').pullSales;
interface Item { doc_id: string; doc_no: string; business_date: string; created_at: string; partner_name: string; partner_phone: string; in_catalog: boolean; total: string; paid: string; debt: string; items: string; payments: { method: string; amount: string }[] }
interface List { linked: boolean; items: Item[]; synced_at: string | null; covered_from: string | null; problem: string }
interface Detail extends Item { before_tax: string; tax: string; note: string; lines: Record<string, unknown>[] }

/** Phiếu 2 gói 54.000 gồm thuế 8%, giảm 10.800 gồm thuế, một quà. */
const doc = (id: string, x: object = {}) => ({ id, docType: 'sale', status: 'approved', docNo: `BL-${id}`, docDate: day(0), branchCode: 'CNKT', createdAt: '2026-12-01T03:04:05.000Z', partner: { code: PHONE, name: 'Chị Hoa' },
  lines: [{ lineKey: '1', sku: 'KHAN', name: 'Khăn giấy', unit: 'Gói', qty: 2, unitPrice: 50000, discount: 10000, amountBeforeTax: 90000, taxCode: 'R08', taxAmount: 7200, isGift: false }, { lineKey: '2', sku: 'MU', name: 'Mũ', unit: 'Cái', qty: 1, unitPrice: 0, discount: 0, amountBeforeTax: 0, taxCode: 'R08', taxAmount: 0, isGift: true }],
  payments: [{ methodCode: 'TM', amount: 50000 }], totals: { beforeTax: 90000, tax: 7200, total: 97200 }, saleType: 'retail', note: 'giao chiều', ...x });
const list = (query = '', who = 'ql', quay = 'KTA'): Promise<List> => k.ok(k.goi(who, 'GET', `/kiot/phieu-ban-ke-toan?quay=${quay}${k.RUN}${query}`));
const ids = async (query = '') => (await list(query)).items.map((x) => x.doc_id);
const due = (full = false) => q(`UPDATE kiot_ban_ke_toan_moc SET tried_at = now() - interval '6 minutes'${full ? ", full_at = now() - interval '25 hours'" : ''} WHERE tenant_id = $1`, [T]);
const serve = (...rows: object[]) => { fake.lists = { [PATH]: rows as Record<string, unknown>[] }; };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotpbkt', { ql: { tenant: ID, role: 'kiot_quan_ly' }, khac: { tenant: ID, role: 'kiot_thu_ngan', branchScope: ['CNKHAC'] } });
  await k.quay(ID, `KTA${k.RUN}`, 'KKT', 'CNKT'); await k.quay(ID, `KTB${k.RUN}`, 'KKT', 'CNKHAC'); await k.quay(ID, `KTC${k.RUN}`, 'KKT');
  pull = (await import('../src/don-ke-toan/keo.js')).pullSales;
  fake = await new FakeKetoan().start(); other = await new FakeKetoan().start();
});
afterAll(async () => { await k?.dong(); await fake?.stop(); await other?.stop(); });
beforeEach(() => { fake.denied = ''; });

describe('L2-BH10 phiếu bán kế toán lập', () => {
  it('chưa nối Kế toán: danh sách rỗng, không báo lỗi, không hỏi ai', async () => {
    expect(await pull(T)).toEqual({ asked: 'none', docs: 0, problem: '' });
    expect(await list()).toEqual({ linked: false, items: [], truncated: false, synced_at: null, covered_from: null, problem: '' });
  });
  it('nối rồi: kéo đủ 92 ngày, chỉ phiếu bán lẻ đã duyệt; nháp, bán buôn, phiếu trả bị loại dù đầu kia có đưa sang', async () => {
    serve(doc('a'), doc('b', { status: 'draft' }), doc('c', { saleType: 'wholesale' }), doc('d', { docType: 'sale_return' }), doc('e', { branchCode: 'CNKHAC' }), doc('f', { docDate: day(-30), saleType: undefined }));
    await connect(T, fake.url, 'kt_phieu_ban_0000000000');
    expect(await pull(T)).toEqual({ asked: 'full', docs: 3, problem: '' });
    expect(await ids()).toEqual(['a', 'f']);
    const l = await list(`&from=${day(0)}&to=${day(0)}`);
    expect(l).toMatchObject({ linked: true, covered_from: day(-91), problem: '' });
    expect(l.synced_at).not.toBeNull();
    expect(l.items).toMatchObject([{ doc_no: 'BL-a', business_date: day(0), partner_name: 'Chị Hoa', partner_phone: PHONE, in_catalog: false, total: '97200', paid: '50000', debt: '47200', items: '3', payments: [{ method: 'TM', amount: '50000' }] }]);
    expect(l.items[0]!.created_at).toBe(`${day(0)}T03:04:05.000Z`); // ngày phiếu, giờ lập
    expect((await list('', 'ql', 'KTB')).items.map((x) => x.doc_id)).toEqual(['e']);
    expect((await list('', 'ql', 'KTC')).items).toEqual([]); // quầy chưa khai chi nhánh
  });
  it('chi tiết: giá và giảm gồm thuế, quà 0đ, ghi chú; chi nhánh khác không xem được; người ngoài chi nhánh bị chặn', async () => {
    const get = (id: string, quay = 'KTA', who = 'ql') => k.goi(who, 'GET', `/kiot/phieu-ban-ke-toan/${id}?quay=${quay}${k.RUN}`);
    const d = await k.ok(get('a')) as Detail;
    expect(d).toMatchObject({ before_tax: '90000', tax: '7200', total: '97200', note: 'giao chiều' });
    expect(d.lines).toEqual([{ line_key: '1', sku: 'KHAN', name: 'Khăn giấy', unit: 'Gói', qty: '2', unit_price: '54000', discount: '10800', gross: '97200', is_gift: false }, { line_key: '2', sku: 'MU', name: 'Mũ', unit: 'Cái', qty: '1', unit_price: '0', discount: '0', gross: '0', is_gift: true }]);
    expect((await get('e')).statusCode).toBe(404);
    expect((await get('a', 'KTA', 'khac')).statusCode).toBe(403);
    expect((await k.goi('khac', 'GET', `/kiot/phieu-ban-ke-toan?quay=KTA${k.RUN}`)).statusCode).toBe(403);
  });
  it('khách có trong danh mục thì lấy số điện thoại của danh mục', async () => {
    await q("INSERT INTO cc_partners (id, tenant_id, code, name, kind, phone, created_by) VALUES ($2, $1, 'KH77', 'Anh Ba', 'customer', '0900000778', 'test')", [T, `01${Date.now()}KH77`.padEnd(26, '0')]);
    serve(doc('a'), doc('g', { partner: { code: 'KH77' } }), doc('h', { partner: undefined }));
    await due(); await pull(T);
    const by = new Map((await list()).items.map((x) => [x.doc_id, x]));
    expect(by.get('g')).toMatchObject({ partner_name: 'Anh Ba', partner_phone: '0900000778', in_catalog: true });
    expect(by.get('h')).toMatchObject({ partner_name: '', partner_phone: '', in_catalog: false });
  });
  it('năm phút mới hỏi lại; lượt 7 ngày xoá phiếu bỏ duyệt trong khoảng đó và không đụng phiếu cũ hơn; lượt 92 ngày mới xoá phiếu cũ', async () => {
    serve(doc('a', { totals: { beforeTax: 90000, tax: 7200, total: 60000 }, payments: [{ methodCode: 'TM', amount: 70000 }] }));
    expect((await pull(T)).asked).toBe('none');
    await due();
    expect(await pull(T)).toEqual({ asked: 'recent', docs: 1, problem: '' });
    expect((await list()).items).toMatchObject([{ doc_id: 'a', total: '60000', paid: '60000', debt: '0' }, { doc_id: 'f' }]); // đã thu không vượt tổng
    await due(true);
    expect((await pull(T)).asked).toBe('full');
    expect(await ids()).toEqual(['a']);
  });
  it('khoá thiếu quyền, Kế toán chưa bật phân hệ, phiếu sai khuôn: giữ bản đang có và nêu lý do; hết lỗi thì câu báo hết', async () => {
    fake.denied = PATH; await due();
    expect(await pull(T)).toMatchObject({ problem: 'permission' });
    expect(await list()).toMatchObject({ problem: 'permission', items: [{ doc_id: 'a' }] });
    fake.denied = ''; serve({ ...doc('a'), totals: null }, doc('i')); await due();
    expect(await pull(T)).toMatchObject({ docs: 1, problem: 'bad_rows' });
    expect(await ids()).toEqual(expect.arrayContaining(['a', 'i']));
    serve(doc('a')); await due(); await pull(T);
    expect(await list()).toMatchObject({ problem: '', items: [{ doc_id: 'a' }] });
  });
  it('phiếu quá 92 ngày không giữ; nhiều hơn một trang vẫn đọc đủ', async () => {
    await q(`UPDATE kiot_ban_ke_toan SET doc_date = $2 WHERE tenant_id = $1 AND doc_id = 'a'`, [T, day(-92)]);
    const many = Array.from({ length: 500 }, (_, i) => doc(`m${i}`));
    const paged = { list: async (path: string) => (new URL(path, 'http://x').searchParams.get('page') === '1' ? many : [doc('cuoi')]) };
    await due(); expect(await pull(T, () => paged)).toMatchObject({ docs: 501 });
    const got = await ids(); expect(got).toHaveLength(501); expect(got).not.toContain('a');
  });
  it('đổi nơi nối: phiếu của nơi cũ bỏ ngay dù nơi mới chưa trả lời, rồi đọc lại đủ 92 ngày', async () => {
    other.denied = PATH;
    await connect(T, other.url, 'kt_phieu_ban_moi_000000');
    expect(await pull(T)).toEqual({ asked: 'full', docs: 0, problem: 'permission' });
    expect(await list()).toMatchObject({ items: [], synced_at: null, covered_from: null, problem: 'permission' });
    other.denied = ''; other.lists = { [PATH]: [doc('n')] }; await due();
    expect((await pull(T)).asked).toBe('full');
    expect(await ids()).toEqual(['n']);
  });
});
