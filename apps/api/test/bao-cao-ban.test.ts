// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:07 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-1 — báo cáo bán hàng qua API thật trên PostgreSQL thử: dòng, phiếu, thu tiền, danh mục, ngày; đơn huỷ không tính, hàng trả, thu nợ, phạm vi chi nhánh.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_310_000 + (Date.now() % 9000), B = A + 10000, D0 = day(0), D1 = day(-1);
let k: Awaited<ReturnType<typeof khung>>, X = '', Y = '', s1: Row, s2: Row, s3: Row, s4: Row, t1: Row, t4: Row, no: Row;
const bc = (path: string, q = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/bao-cao/${path}?from=${D1}&to=${D0}${q}`), xem = (path: string, q = '', ten = 'tn'): Promise<Row> => k.ok(bc(path, q, ten));
const ban = (quay: string, body: Row): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: quay + k.RUN, ...body }));
const tra = (quay: string, sale: Row, qty: string): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: quay + k.RUN, sale_no: sale.sale_no, refund_method: 'TM', reason: 'đổi ý', lines: [{ line_key: 'a', qty }] }));

beforeAll(async () => {
  k = await khung('kiotbcb', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, khac: { tenant: B, role: 'kiot_quan_ly' }, la: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-xem'] } });
  await k.quay(A, `A${k.RUN}`, `K${k.RUN}`, 'CN1'); await k.quay(A, `B${k.RUN}`, `K${k.RUN}`, 'CN2'); await k.quay(B, `A${k.RUN}`, `K${k.RUN}`, 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, `K${k.RUN}`, '100', [{ unit: 'Lốc', ratio: 4 }]); Y = await k.hang('ql', `Y${k.RUN}`, `K${k.RUN}`, '100');
  await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: X, unit: 'Lốc', kho: '', gia: '380000' }));
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử báo cáo' }));
  await pgq("WITH c AS (INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES ($1, 'group', 'SUA', 'Sữa', 't') RETURNING id), d AS (INSERT INTO cc_categories (tenant_id, kind, code, name, parent_id, created_by) SELECT $1, 'group', 'BOT', 'Sữa bột', id, 't' FROM c RETURNING id) UPDATE cc_items SET category_id = d.id FROM d WHERE cc_items.id = $2", [A, X], true);
  const khach = { partner_name: 'Chị Hoa', partner_phone: '0955000011' };
  s1 = await ban('A', { lines: [{ line_key: 'a', item_id: X, unit: 'Lốc', qty: '2', discount_gross: '20000', manual_reason: 'khách quen' }, { line_key: 'q', item_id: Y, qty: '1', is_gift: true, manual_reason: 'tặng thêm' }], payments: [{ method: 'TM', amount: '500000', tendered: '500000' }, { method: 'CK', amount: '240000', reference: 'FT99' }], ...khach });
  s2 = await ban('A', { lines: [{ line_key: 'a', item_id: Y, qty: '3' }], payments: [{ method: 'TM', amount: '100000' }], debt: '200000', ...khach });
  s3 = await ban('A', { lines: [{ line_key: 'a', item_id: Y, qty: '7' }], payments: [{ method: 'QR', amount: '700000' }], qr_wait: true });
  await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s3.sale_id}/huy`, { reason: 'khách không chuyển' }));
  await ban('A', { lines: [{ line_key: 'a', item_id: Y, qty: '9' }], payments: [{ method: 'QR', amount: '900000' }], qr_wait: true }); // còn chờ tiền
  s4 = await ban('B', { lines: [{ line_key: 'a', item_id: Y, qty: '2' }], payments: [{ method: 'CK', amount: '200000' }] });
  await pgq('UPDATE kiot_sale SET business_date = $3 WHERE tenant_id = $1 AND doc_ref = $2', [A, s1.sale_id, D1], true);
  for (const branch of ['CN1', 'CN2']) await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/tra-hang', { branch, tax_code: '0101243150', bad_kho: '', return_days: null, accept_other: true, reason: 'hai chi nhánh cùng mã số thuế' }));
  t1 = await tra('A', s1, '1'); t4 = await tra('A', s4, '1');
  no = await k.ok(k.goi('ql', 'POST', '/kiot/thu-no', { quay: `A${k.RUN}`, partner_code: khach.partner_phone, payments: [{ method: 'CK', amount: '50000', reference: 'FT77' }], note: 'trả bớt' }));
});
afterAll(() => k?.dong());

describe('L4-BCB báo cáo bán hàng', () => {
  it('một dòng một mặt hàng: bán, trả, tất cả; dòng trả ghi số dương nhưng doanh thu âm; đơn huỷ, đơn chờ tiền và đơn chi nhánh khác không có; tổng tính trên cả khoảng lọc', async () => {
    const r = await xem('dong-ban');
    expect(r).toMatchObject({ chi_nhanh: 'CN1', from: D1, to: D0, total: 3, page: 1, page_size: 500, sums: { gross: '1040000', revenue: '1040000', discount: expect.any(String), tax: expect.any(String) } });
    expect(r.items.map((x: Row) => [x.doc, x.sku, x.unit, x.qty, x.base_qty, x.gross, x.revenue])).toEqual([[s1.sale_no, `X${k.RUN}`, 'Lốc', '2', '8', '740000', '740000'], [s1.sale_no, `Y${k.RUN}`, 'Chai', '1', '1', '0', '0'], [s2.sale_no, `Y${k.RUN}`, 'Chai', '3', '3', '300000', '300000']]);
    expect(r.items[0]).toMatchObject({ sale_id: s1.sale_id, business_date: D1, is_return: false, group: 'Sữa / Sữa bột', base_unit: 'Chai', price: '380000', discount: '20000', partner_name: 'Chị Hoa', partner_phone: '0955000011', methods: ['TM', 'CK'], note: 'khách quen', created_by_name: 'ql', created_by: 'user:ql', sale_branch: 'CN1', lots: [] });
    expect([r.items[2].methods, r.items[2].group]).toEqual([['TM', 'debt'], '']);
    const v = await xem('dong-ban', '&kind=return');
    expect(v.items.map((x: Row) => [x.is_return, x.doc, x.sale_id, x.unit, x.qty, x.price, x.gross, x.revenue, x.note, x.methods, x.sale_branch])).toEqual([[true, t1.return_no, s1.sale_id, 'Lốc', '1', '370000', '370000', '-370000', 'đổi ý', ['TM'], 'CN1'], [true, t4.return_no, s4.sale_id, 'Chai', '1', '100000', '100000', '-100000', 'đổi ý', ['TM'], 'CN2']]);
    expect(await xem('dong-ban', '&kind=all')).toMatchObject({ total: 5, sums: { gross: '1510000', revenue: '570000' } });
  });
  it('tìm theo phiếu, mã, tên, khách trên cả khoảng; ký tự đại diện là chữ thường; chia trang nối tiếp, tổng không đổi theo trang', async () => {
    const ma = async (q: string) => (await xem('dong-ban', `&kind=all&q=${encodeURIComponent(q)}`)).total;
    expect([await ma(s2.sale_no), await ma(`X${k.RUN}`), await ma('chị hoa'), await ma('0955000011'), await ma('%'), await ma('không có')]).toEqual([1, 2, 4, 4, 0, 0]);
    const p1 = await xem('dong-ban', '&kind=all&page_size=2'), p3 = await xem('dong-ban', '&kind=all&page_size=2&page=3');
    expect([p1.items.length, p3.items.length, p1.total, p3.total, p3.sums.revenue]).toEqual([2, 1, 5, 5, '570000']);
    const du = await xem('dong-ban', '&kind=all'); expect([...p1.items, ...(await xem('dong-ban', '&kind=all&page_size=2&page=2')).items, ...p3.items]).toEqual(du.items);
  });
  it('số lô và hạn dùng của dòng bán, dòng trả lấy từ sổ lô', async () => {
    const [lo] = await pgq("INSERT INTO kiot_lot (tenant_id, item_id, lot_no, exp_date) VALUES ($1, $2, 'L2511', '2027-03-01') RETURNING id", [A, X], true);
    await pgq("INSERT INTO kiot_lot_move (tenant_id, move_id, lot_id, item_id, kho, qty_base, how, doc_ref, created_by) SELECT tenant_id, id, $3, item_id, kho, qty_base, 'fefo', source_doc_ref, 't' FROM kiot_stock_move WHERE tenant_id = $1 AND source_doc_ref = $2 AND item_id = $4", [A, s1.sale_id, lo!.id, X], true);
    expect((await xem('dong-ban')).items.map((x: Row) => x.lots)).toEqual([[{ lot_no: 'L2511', exp_date: '2027-03-01', qty: '8' }], [], []]);
    await pgq('DELETE FROM kiot_lot_move WHERE lot_id = $1', [lo!.id], true); await pgq('DELETE FROM kiot_lot WHERE id = $1', [lo!.id], true); // lô thử không có sổ tồn lô đi kèm
  });
  it('một dòng một phiếu: còn nợ đã trừ phần khách trả sau; phiếu trả ghi tổng âm, không còn nợ; đơn có quà tặng tay được đánh dấu', async () => {
    const r = await xem('phieu-ban', '&kind=all');
    expect(r.items.map((x: Row) => [x.doc, x.total, x.paid, x.debt, x.manual_gift, x.sale_branch])).toEqual([[s1.sale_no, '740000', '740000', '0', true, 'CN1'], [s2.sale_no, '300000', '150000', '150000', false, 'CN1'], [t1.return_no, '-370000', '370000', '0', false, 'CN1'], [t4.return_no, '-100000', '100000', '0', false, 'CN2']]);
    expect(r).toMatchObject({ total: 4, sums: { total: '570000', paid: '1360000', debt: '150000' } });
    expect([(await xem('phieu-ban')).total, (await xem('phieu-ban', '&kind=return')).total, (await xem('phieu-ban', '&q=hoa')).total, (await xem('phieu-ban', `&kind=all&q=${t4.return_no}`)).items[0].methods]).toEqual([2, 2, 2, ['TM']]);
  });
  it('thu tiền: mỗi hình thức một dòng, phiếu thu nợ vào ngày thu, phần ghi nợ không phải tiền thu; lọc hình thức vẫn thấy tổng mọi hình thức', async () => {
    const r = await xem('thu-tien');
    expect(r.items.map((x: Row) => [x.kind, x.receipt_no, x.sale_no, x.method, x.amount])).toEqual([['sale', s1.sale_no, s1.sale_no, 'TM', '500000'], ['sale', 'FT99', s1.sale_no, 'CK', '240000'], ['sale', s2.sale_no, s2.sale_no, 'TM', '100000'], ['debt', no.receipts[0].receipt_no, s2.sale_no, 'CK', '50000']]);
    expect(r).toMatchObject({ total: 4, sum: '890000', by_method: [{ method: 'TM', amount: '600000' }, { method: 'CK', amount: '290000' }] });
    expect(r.items[3]).toMatchObject({ sale_id: s2.sale_id, partner_name: 'Chị Hoa', note: 'trả bớt', created_by_name: 'ql', sale_branch: 'CN1' });
    const ck = await xem('thu-tien', '&method=CK'); expect([ck.total, ck.sum, ck.items.length, ck.by_method.length]).toEqual([2, '290000', 2, 2]);
    expect((await xem('thu-tien', '&page_size=3&page=2')).items.map((x: Row) => x.kind)).toEqual(['debt']);
  });
  it('cột Ngân hàng: tài khoản khai cho chi nhánh, chưa khai thì theo khai chung; tiền mặt để trống; QR chưa khai thì lấy cấu hình QR đã duyệt; khai trùng bị từ chối', async () => {
    const khai = (tai_khoan: string, chi_nhanh = '', hinh_thuc = 'CK', ai = 'ql') => k.goi(ai, 'POST', '/kiot/tai-khoan-thu', { chi_nhanh, hinh_thuc, tai_khoan }), nh = async () => [...new Set((await xem('thu-tien')).items.map((x: Row) => `${x.method}:${x.bank}`))].sort();
    expect(await nh()).toEqual(['CK:', 'TM:']);
    await k.ok(khai('ACB 111')); expect(await nh()).toEqual(['CK:ACB 111', 'TM:']);
    await k.ok(khai('MB 333', 'CN9')); await k.ok(khai('VCB 222', 'CN1')); expect(await nh()).toEqual(['CK:VCB 222', 'TM:']);
    const lap = await khai('TCB 444', 'CN1'); expect([lap.statusCode >= 400 && lap.statusCode < 500, (await khai('X', 'CN1', 'TM')).statusCode, (await khai('X', 'CN2', 'CK', 'tn')).statusCode]).toEqual([true, 400, 403]);
    await pgq("INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, bank_bin, account_number, submitted_by, status, reviewed_at) VALUES ($1, 'CN1', 'a', 'b', 'c', '970436', '0123', 't', 'pending', NULL)", [A], true);
    const doi = (cu: string, moi: string) => pgq("UPDATE kiot_sale_payment SET method_code = $3 WHERE tenant_id = $1 AND method_code = $4 AND sale_id = (SELECT id FROM kiot_sale WHERE doc_ref = $2)", [A, s2.sale_id, moi, cu], true);
    await doi('TM', 'QR'); expect(await nh()).toEqual(['CK:VCB 222', 'QR:', 'TM:']);
    await pgq("UPDATE kiot_qr_config SET status = 'approved', reviewed_at = now() WHERE tenant_id = $1", [A], true); expect(await nh()).toEqual(['CK:VCB 222', 'QR:Vietcombank 0123', 'TM:']);
    await k.ok(khai('VCB 999', '', 'QR')); expect(await nh()).toEqual(['CK:VCB 222', 'QR:VCB 999', 'TM:']); await doi('QR', 'TM');
  });
  it('theo danh mục và theo ngày: số lượng quy về ĐVT nhỏ nhất, đã trừ hàng trả; chọn nhóm cha gồm nhóm con; ngày không bán vẫn có dòng', async () => {
    const r = await xem('theo-danh-muc');
    expect(r.items.map((x: Row) => [x.sku, x.group, x.qty, x.revenue])).toEqual([[`X${k.RUN}`, 'Sữa / Sữa bột', '4', '370000'], [`Y${k.RUN}`, '', '3', '200000']]);
    expect(r).toMatchObject({ sums: { qty: '7', revenue: '570000' }, groups: [{ code: 'BOT', name: 'Sữa bột', parent: 'SUA' }, { code: 'SUA', name: 'Sữa', parent: null }] });
    expect((await xem('theo-danh-muc', '&groups=SUA')).items.map((x: Row) => x.sku)).toEqual([`X${k.RUN}`]);
    const n = await k.ok(k.goi('tn', 'GET', `/kiot/bao-cao/theo-ngay?from=${day(-2)}&to=${D0}`));
    expect(n.items).toEqual([{ date: day(-2), qty: '0', revenue: '0', share: '0' }, { date: D1, qty: '9', revenue: '740000', share: '129.82' }, { date: D0, qty: '-2', revenue: '-170000', share: '-29.82' }]);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/bao-cao/theo-ngay?from=${D1}&to=${D0}&groups=SUA`))).sums).toEqual({ qty: '4', revenue: '370000' });
  });
  it('đổi hàng: phần đối trừ là đã trả nhưng không phải tiền thu; dòng đi bill Z mang số bill Z; sửa hình thức thu thì báo cáo theo hình thức mới', async () => {
    const d = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: `A${k.RUN}`, return: { sale_no: s1.sale_no, lines: [{ line_key: 'a', qty: '1' }, { line_key: 'q', qty: '1' }], reason: 'đổi lốc lẻ' }, order: { lines: [{ line_key: 'n', item_id: X, qty: '4' }, { line_key: 'z', item_id: Y, qty: '1', is_gift: true, manual_reason: 'quà', bill_z: true }], payments: [{ method: 'TM', amount: '30000' }] } })), m = (d.sale ?? d.order) as Row;
    const p = (await xem('phieu-ban')).items.find((x: Row) => x.doc === m.sale_no);
    expect([p.total, p.paid, p.debt, p.methods]).toEqual(['400000', '400000', '0', ['TM', 'offset']]);
    expect((await xem('dong-ban', `&q=${m.sale_no}`)).items.map((x: Row) => [x.doc, x.gross])).toEqual([[m.sale_no, '400000'], [`${m.sale_no}Z`, '0']]);
    const cua = async () => (await xem('thu-tien')).items.filter((x: Row) => x.sale_no === m.sale_no).map((x: Row) => [x.method, x.amount]);
    expect(await cua()).toEqual([['TM', '30000']]);
    const xemDon = await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${m.sale_id}`));
    await pgq("INSERT INTO kiot_payment_fix (tenant_id, collection_id, sale_id, before, lines, reason, created_by) SELECT $1, $2, id, '[]', '[{\"method\":\"CK\",\"amount\":\"20000\"},{\"method\":\"POS\",\"amount\":\"10000\"}]', 'nhầm', 't' FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $3", [A, xemDon.payments[0].origin_id, m.sale_id], true);
    expect(await cua()).toEqual([['CK', '20000'], ['POS', '10000']]);
    expect((await xem('phieu-ban')).items.find((x: Row) => x.doc === m.sale_no).methods).toEqual(['CK', 'POS', 'offset']);
  });
  it('chỉ xem chi nhánh mình: chi nhánh khác 403, quản lý phải chọn chi nhánh, thiếu quyền 403, cửa hàng khác không thấy gì', async () => {
    for (const p of ['dong-ban', 'phieu-ban', 'thu-tien', 'theo-danh-muc', 'theo-ngay']) {
      expect((await bc(p, '&chi_nhanh=CN2')).statusCode, p).toBe(403); expect((await bc(p, '', 'la')).statusCode, p).toBe(403);
      expect((await bc(p, '', 'ql')).json().error.details.code, p).toBe('BRANCH_REQUIRED');
    }
    expect((await xem('phieu-ban', '&chi_nhanh=CN2', 'ql')).items.map((x: Row) => x.doc)).toEqual([s4.sale_no]);
    expect((await xem('dong-ban', '', 'khac')).total).toBe(0);
  });
  it('bỏ trống ngày là hôm nay; khoảng sai chặn: thiếu, ngược, quá 92 ngày', async () => {
    expect(await k.ok(k.goi('tn', 'GET', '/kiot/bao-cao/phieu-ban'))).toMatchObject({ from: D0, to: D0, total: 2 });
    const loi = async (q: string) => { const r = await k.goi('tn', 'GET', `/kiot/bao-cao/theo-ngay?${q}`); return [r.statusCode, r.json().error.details.code]; };
    expect([await loi(`from=&to=${D0}`), await loi(`from=${D0}&to=${D1}`), await loi(`from=${day(-92)}&to=${D0}`)]).toEqual([[400, 'RANGE_MISSING'], [400, 'RANGE_INVALID'], [400, 'RANGE_TOO_LONG']]);
  });
});
