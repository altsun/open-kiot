// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] L4-TON — báo cáo tồn, sổ kho, phát sinh, thẻ kho qua HTTP thật trên PostgreSQL; số liệu do chính các lệnh bán, trả, kiểm kê, chuyển kho của Kiot ghi ra.
//   Kỳ vọng tính tay theo open-pos@104b3075 khoKetoan.ts, khoTheoKho.ts (tách theo kho) và class-tgs-pos-bctk-sales-service.php.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 890000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, K1: string, Q1: string, K2: string, KT: string, sale: { sale_no: string };
const P = '/kiot/ton-kho';
const xem = (ten: string, duong: string, q = '') => k.goi(ten, 'GET', `${P}/${duong}?chi_nhanh=CN1${q}`);
const chuyen = (from: string, to: string, qty: string) => k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho', { from_kho: from, to_kho: to, lines: [{ line_key: 'a', item_id: X, qty }] }));

beforeAll(async () => {
  k = await khung('kiottk', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn1: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] },
    ngoai: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ton-kho-xem'] }, qlb: { tenant: B, role: 'kiot_quan_ly' } });
  [K1, Q1, K2, KT] = ['K1', 'Q1', 'K2', 'KT'].map((x) => `${x}${k.RUN}`) as [string, string, string, string];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `Q${k.RUN}`, Q1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2'); await k.quay(B, `A${k.RUN}`, K1, 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, K1, '100', [{ unit: 'Thùng', ratio: 24 }]); Y = await k.hang('ql', `Y${k.RUN}`, K1, '5');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KT, lines: [{ item_id: X, counted: '30' }] }));
  await pgq(`UPDATE kiot_stock_move SET created_at = now() - interval '3 days' WHERE tenant_id = $1`, [A], true); // tồn đầu có từ ba ngày trước
  sale = await k.ban('ql', `A${k.RUN}`, X, [{ method: 'TM', amount: '700000' }], '7');
  await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: `A${k.RUN}`, sale_no: sale.sale_no, refund_method: 'TM', reason: 'đổi ý', lines: [{ line_key: '1', qty: '2' }] }));
  await chuyen(K1, Q1, '3');            // cùng chi nhánh: nhận luôn
  await chuyen(K1, K2, '10');           // đang đi sang CN2
  const nhan = await chuyen(KT, K1, '4'); // kho tổng về CN1, nhận 1
  await k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho/nhan', { transfer_ref: nhan.transfer_ref, lines: [{ line_key: 'a', qty: '1' }] }));
  const huy = await chuyen(K1, K2, '6');
  await k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho/huy', { transfer_ref: huy.transfer_ref }));
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K1, lines: [{ item_id: X, counted: '80' }] }));
});
afterAll(() => k?.dong());

describe('L4-TON báo cáo tồn, sổ kho, thẻ kho', () => {
  it('báo cáo tồn: mỗi mã × kho một dòng, kho của quầy trước; đang về, giá theo ĐVT nhỏ nhất, quy ra thùng; không số vốn', async () => {
    const r = await k.ok(xem('tn1', 'bao-cao'));
    expect(r.khos).toEqual([K1, Q1]);
    expect(r.rows.map((x: { sku: string; kho: string; qty: string; in_transit: string }) => [x.sku, x.kho, x.qty, x.in_transit])).toEqual([[`X${k.RUN}`, K1, '80', '3'], [`X${k.RUN}`, Q1, '3', '0'], [`Y${k.RUN}`, K1, '5', '0']]);
    expect(r.rows[0]).toMatchObject({ item_id: X, name: `Hàng X${k.RUN}`, unit: 'Chai', price: '100000', sale_unit: 'Thùng', sale_unit_ratio: '24', sale_qty: { text: '3 Thùng (+8 Chai lẻ)' } });
    expect(JSON.stringify(r)).not.toMatch(/von|cost|amount/);
    expect((await k.ok(xem('tn1', 'bao-cao', `&q=${encodeURIComponent('hang y')}`))).rows.map((x: { sku: string }) => x.sku)).toEqual([`Y${k.RUN}`]);
  });

  // L4-MAN-TON — cột Alias và cột nhóm hàng của màn Báo cáo tồn kho
  it('báo cáo tồn kèm mã phụ đang dùng và nhóm hàng của danh mục; mặt hàng chưa có thì để trống', async () => {
    await pgq(`INSERT INTO cc_item_codes (tenant_id, item_id, kind, code, valid_from, valid_to, created_by) VALUES ($1, $2, 'alias', $3 || '-B', current_date, NULL, 'test'), ($1, $2, 'alias', $3 || '-A', current_date, NULL, 'test'), ($1, $2, 'alias', $3 || '-CU', current_date, current_date, 'test'), ($1, $2, 'barcode', $3 || '-V', current_date, NULL, 'test')`, [A, X, k.RUN]);
    await pgq(`WITH g AS (INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES ($1, 'group', $3, 'Nước giải khát', 'test') RETURNING id) UPDATE cc_items SET category_id = (SELECT id FROM g) WHERE id = $2`, [A, X, `G${k.RUN}`]);
    const r = await k.ok(xem('tn1', 'bao-cao'));
    expect(r.rows.map((x: { alias: string; group: string }) => [x.alias, x.group])).toEqual([[`${k.RUN}-A, ${k.RUN}-B`, 'Nước giải khát'], [`${k.RUN}-A, ${k.RUN}-B`, 'Nước giải khát'], ['', '']]);
  });

  it('mặt hàng đã ngừng dùng mà còn tồn vẫn nằm trong báo cáo, sổ kho, thẻ kho', async () => {
    await pgq(`UPDATE cc_items SET status = 'retired', retired_at = now() WHERE id = $1`, [X], true);
    try {
      expect((await k.ok(xem('tn1', 'bao-cao'))).rows[0]).toMatchObject({ item_id: X, name: `Hàng X${k.RUN}`, unit: 'Chai', qty: '80', price: '0' });
      expect((await k.ok(xem('tn1', 'so-kho'))).rows[0]).toMatchObject({ item_id: X, ton_cuoi: '80' });
      expect((await k.ok(xem('tn1', 'the-kho', `&sku=X${k.RUN}`))).ton_cuoi).toBe('83');
    } finally { await pgq(`UPDATE cc_items SET status = 'active', retired_at = NULL WHERE id = $1`, [X], true); }
  });

  it('hàng đang về mà kho chưa có tồn vẫn có dòng; bán hết thì hết dòng', async () => {
    const r = await k.ok(k.goi('tn2', 'GET', `${P}/bao-cao?chi_nhanh=CN2`));
    expect(r.rows.map((x: { sku: string; qty: string; in_transit: string }) => [x.sku, x.qty, x.in_transit])).toEqual([[`X${k.RUN}`, '0', '10']]);
    const ve = async () => (await k.ok(k.goi('tn2', 'GET', `${P}/bao-cao?chi_nhanh=CN2`))).rows.map((x: { qty: string; in_transit: string }) => [x.qty, x.in_transit]);
    const [di] = await pgq("SELECT transfer_ref FROM kiot_chuyen_kho WHERE tenant_id = $1 AND to_kho = $2 AND status = 'shipped'", [A, K2]);
    await k.ok(k.goi('tn2', 'POST', '/kiot/chuyen-kho/nhan', { transfer_ref: di!.transfer_ref, lines: [{ line_key: 'a', qty: '4' }] }));
    expect(await ve()).toEqual([['4', '6']]);
    await k.ok(k.goi('tn2', 'POST', '/kiot/chuyen-kho/bo-nhan', { transfer_ref: di!.transfer_ref }));
    expect(await ve()).toEqual([['0', '10']]);
    await k.ban('ql', `A${k.RUN}`, Y, [{ method: 'TM', amount: '500000' }], '5');
    expect((await k.ok(xem('tn1', 'bao-cao'))).rows.some((x: { item_id: string }) => x.item_id === Y)).toBe(false);
  });

  it('sổ kho hôm nay: tồn đầu, từng cột, tồn cuối; phiếu huỷ trừ lại cột xuất nội bộ, không thành nhập', async () => {
    const r = await k.ok(xem('tn1', 'so-kho')), [x, q] = r.rows;
    // 100 đầu kỳ; bán 7, trả 2, xuất nội bộ 3 + 10 (6 đã huỷ), nhận 1, kiểm kê còn 80 ⇒ chênh −3
    expect(x).toMatchObject({ kho: K1, ton_dau: '100', nhap: '0', nhap_lai: '2', nhap_nb: '1', xuat_nb: '13', xuat_ban: '7', xuat_tra: '0', xuat_dc: '0', dc_signed: '-3', khac: '0', ton_cuoi: '80' });
    expect(100 + 2 + 1 - 13 - 7 - 3).toBe(80);
    expect(q).toMatchObject({ kho: Q1, ton_dau: '0', nhap_nb: '3', ton_cuoi: '3' });
    expect(r).toMatchObject({ from: day(0), to: day(0) });
  });

  it('kỳ trong quá khứ chỉ thấy tồn lúc đó; kỳ gồm ngày nhập đầu thì tồn đầu 0; ngày ngược, ngày không có ⇒ 400', async () => {
    const cu = await k.ok(xem('tn1', 'so-kho', `&from=${day(-4)}&to=${day(-1)}`));
    expect(cu.rows.map((x: { sku: string; ton_dau: string; ton_cuoi: string }) => [x.sku, x.ton_dau, x.ton_cuoi])).toEqual([[`X${k.RUN}`, '0', '100'], [`Y${k.RUN}`, '0', '5']]);
    expect((await xem('tn1', 'so-kho', `&from=${day(0)}&to=${day(-1)}`)).body).toContain('RANGE_INVALID');
    expect((await xem('tn1', 'so-kho', '&from=2026-02-30')).statusCode).toBe(400);
  });

  it('chuyển động 23:30 và 00:30 giờ Việt Nam thuộc hai ngày', async () => {
    const them = (luc: string, key: string) => pgq(`INSERT INTO kiot_stock_move (tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, created_by, created_at)
      VALUES ($1, $2, $3, 1, 'adjust', $4, $5, 'test', $6::timestamptz)`, [A, Y, Q1, `kiot.kiem-ke:${'0'.repeat(26)}`, key, luc]);
    await them(`${day(-9)} 23:30+07`, 'a'); await them(`${day(-8)} 00:30+07`, 'b');
    const r = await k.ok(k.goi('ql', 'GET', `${P}/so-kho?kho=${Q1}&from=${day(-8)}&to=${day(-8)}`));
    expect(r.rows).toEqual([expect.objectContaining({ item_id: Y, ton_dau: '1', dc_signed: '1', ton_cuoi: '2' })]);
  });

  it('phát sinh: chỉ mã có ghi trong kỳ, kèm tóm tắt', async () => {
    const r = await k.ok(xem('tn1', 'phat-sinh', `&kho=${K1}`));
    expect(r.items.find((x: { item_id: string }) => x.item_id === X)).toMatchObject({ kho: K1, times: 8, summary: 'Khách trả 2 · Nhập NB 1 · Xuất NB 13 · Xuất bán 7 · ĐC ± -3', ton_dau: '100', ton_cuoi: '80' });
    expect((await k.ok(xem('tn1', 'phat-sinh', `&from=${day(-2)}&to=${day(-1)}`))).items).toEqual([]);
  });

  it('thẻ kho: từng lần ghi có số phiếu, luỹ kế tới tồn cuối, tồn đầu cuối từng kho khớp sổ kho và số dư', async () => {
    const r = await k.ok(xem('tn1', 'the-kho', `&sku=X${k.RUN}`));
    expect(r).toMatchObject({ product: { item_id: X, unit: 'Chai' }, ton_dau: '100', ton_cuoi: '83', by_kho: [{ kho: K1, ton_dau: '100', ton_cuoi: '80' }, { kho: Q1, ton_dau: '0', ton_cuoi: '3' }] });
    expect(r.rows[0]).toMatchObject({ kho: K1, phieu: sale.sale_no, dien_giai: 'Xuất bán', nhap: '0', xuat: '7', ton_luy_ke: '93' });
    expect(r.rows.map((x: { dien_giai: string }) => x.dien_giai)).toEqual(['Xuất bán', 'Nhập lại (hoàn)', 'Xuất chuyển kho', 'Nhập chuyển kho', 'Xuất chuyển kho', 'Nhập chuyển kho', 'Xuất chuyển kho', 'Hoàn xuất chuyển kho', 'Điều chỉnh SL']);
    expect(r.rows[1].phieu).toMatch(/\S/); expect(r.rows[2].phieu).toMatch(/\S/);
    expect(r.rows.at(-1).ton_luy_ke).toBe('83');
    const [b] = await pgq('SELECT sum(qty_base)::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = ANY($3)', [A, X, [K1, Q1]]);
    expect(b!.q).toBe(83);
    expect((await xem('tn1', 'the-kho', '&sku=KHONGCO')).statusCode).toBe(404);
  });

  it('chứng từ gốc của dòng thẻ kho: đơn bán, phiếu trả, phiếu chuyển, kiểm kê; phiếu không ghi vào kho đang xem ⇒ 404', async () => {
    const the = (await k.ok(xem('tn1', 'the-kho', `&sku=X${k.RUN}`))).rows as { doc_ref: string; phieu: string; dien_giai: string }[];
    const mo = (dg: string, q = '') => k.ok(xem('tn1', 'chung-tu', `&ref=${the.find((x) => x.dien_giai === dg)!.doc_ref}${q}`));
    expect(await mo('Xuất bán')).toMatchObject({ code: sale.sale_no, type_label: 'Đơn bán', total: '700000', items: [{ sku: `X${k.RUN}`, unit: 'Chai', qty: '7', price: '100000' }] });
    expect(await mo('Nhập lại (hoàn)')).toMatchObject({ type_label: 'Phiếu trả hàng', note: 'đổi ý', total: '200000', items: [{ qty: '2', price: '100000' }] });
    expect(await mo('Nhập chuyển kho')).toMatchObject({ type_label: 'Phiếu chuyển kho', items: [{ qty: '3', price: '0' }] });
    expect(await mo('Điều chỉnh SL')).toMatchObject({ code: '', type_label: 'Kiểm kê', items: [{ sku: `X${k.RUN}`, qty: '-3' }] });
    const ban = the.find((x) => x.dien_giai === 'Xuất bán')!.doc_ref;
    expect((await k.goi('tn2', 'GET', `${P}/chung-tu?chi_nhanh=CN2&ref=${ban}`)).statusCode).toBe(404);
    expect((await k.goi('qlb', 'GET', `${P}/chung-tu?chi_nhanh=CN1&ref=${ban}`)).statusCode).toBe(404);
  });

  it('tìm mã cho thẻ kho: theo mã, tên; mọi mã kể cả hết tồn; ô trống ⇒ rỗng; ký tự % là chữ thường', async () => {
    const tim = async (q: string) => (await k.ok(xem('tn1', 'tim-ma', `&q=${encodeURIComponent(q)}`))).rows;
    expect(await tim(`x${k.RUN}`)).toEqual([{ item_id: X, sku: `X${k.RUN}`, name: `Hàng X${k.RUN}`, unit: 'Chai', qty: '83' }]);
    expect((await tim(k.RUN)).map((x: { item_id: string }) => x.item_id)).toEqual([X, Y]);
    expect(await tim('')).toEqual([]); expect(await tim('%')).toEqual([]);
  });

  it('kho tổng chỉ người không giới hạn chi nhánh; chi nhánh khác, không quyền ⇒ 403; nhiều chi nhánh phải chọn; cửa hàng khác không thấy', async () => {
    expect((await k.ok(k.goi('ql', 'GET', `${P}/bao-cao?kho=${KT}`))).rows).toEqual([expect.objectContaining({ kho: KT, qty: '26' })]);
    for (const duong of ['bao-cao?', 'so-kho?', 'phat-sinh?', `the-kho?sku=X${k.RUN}&`, 'chung-tu?ref=x&', 'tim-ma?q=X&']) {
      expect((await k.goi('tn1', 'GET', `${P}/${duong}kho=${KT}`)).statusCode, duong).toBe(403);
      expect((await k.goi('tn1', 'GET', `${P}/${duong}kho=${K2}`)).statusCode, duong).toBe(403);
      expect((await k.goi('tn2', 'GET', `${P}/${duong}chi_nhanh=CN1`)).statusCode, duong).toBe(403);
      expect((await k.goi('ngoai', 'GET', `${P}/${duong}chi_nhanh=CN1`)).statusCode, duong).toBe(403);
      expect((await k.goi('ql', 'GET', `${P}/${duong}`)).body, duong).toContain('BRANCH_REQUIRED');
    }
    expect((await k.ok(k.goi('qlb', 'GET', `${P}/bao-cao?chi_nhanh=CN1`))).rows).toEqual([]);
    expect((await k.goi('qlb', 'GET', `${P}/the-kho?chi_nhanh=CN1&sku=X${k.RUN}`)).statusCode).toBe(404);
  });
});
