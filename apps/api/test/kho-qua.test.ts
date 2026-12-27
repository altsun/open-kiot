// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:44 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — kho quà riêng của chi nhánh: bán, huỷ, trả, đổi hàng, chuyển hàng sang kho quà, chứng từ Kế toán. API và PostgreSQL thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { khung, pgq } from './quy-khung.js';

const A = 2_010_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', BAN = '', KKM = '', LOI = '', AO = '', QUA = '', CT = '';
const dong = (item: string, qty: string, key = '1', them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const tang = (item: string, qty: string) => dong(item, qty, 'T', { is_gift: true, manual_reason: 'Khách quen' });
const TM = (amount: string) => (amount === '0' ? [] : [{ method: 'TM', amount }]);
const ban = (lines: object[], tien: string, them: object = {}, ten = 'ql', quay = Q) => k.goi(ten, 'POST', '/kiot/ban-hang', { quay, lines, payments: TM(tien), ...them });
const gia = (lines: object[], promo: object = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo }));
const chuyen = (item: string, qty: string, ten = 'tn', quay = Q) => k.goi(ten, 'POST', '/kiot/chuyen-kho/kho-qua', { quay, item_id: item, qty });
const xem = (ids: string, ten = 'tn', quay = Q) => k.goi(ten, 'GET', `/kiot/ban-hang/kho-qua?quay=${quay}&ids=${ids}`);
const ma = async (r: ReturnType<typeof ban>) => { const x = await r, d = x.json().error?.details; return [x.statusCode, d?.code]; };
const ton = async (kho: string, item: string) => Number((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, item]))[0]?.q ?? 0);
const boTon = async () => [await ton(BAN, AO), await ton(KKM, AO), await ton(BAN, QUA), await ton(KKM, QUA)];
const dat = async (kho: string, item: string, n: string) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: item, counted: n }] }));
const datLai = async () => { await dat(BAN, AO, '100'); await dat(KKM, AO, '5'); await dat(BAN, QUA, '50'); await dat(KKM, QUA, '5'); };
const khoSo = async (bang: 'sale' | 'return', ref: string) => (await pgq(`SELECT l.line_key AS k, l.kho_so AS s FROM kiot_${bang}_line l JOIN kiot_${bang} h ON h.id = l.${bang}_id WHERE h.tenant_id = $1 AND h.doc_ref = $2 ORDER BY l.id`, [A, ref])).map((r) => [r.k, r.s]);

beforeAll(async () => {
  k = await khung('kiotkq', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] } });
  // mã kho quà đứng TRƯỚC mã kho bán: thứ tự khoá không trùng thứ tự viết đơn
  Q = `Q${k.RUN}`; BAN = `KB${k.RUN}`; KKM = `AQ${k.RUN}`; LOI = `LO${k.RUN}`;
  await k.quay(A, Q, BAN, 'CN1'); await k.quay(A, `X${k.RUN}`, `KX${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, BAN, '100'); QUA = await k.hang('ql', `QT${k.RUN}`, BAN, '50');
  CT = (await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: 'M2T1', name: 'Mua 2 tặng 1', kind: 'buy_get', active: true, rules: [{ type: 'buy_get', buy: [{ item_id: AO, qty: '2' }], gifts: [{ item_id: AO, qty: 1 }] }] }))).id;
});
afterAll(() => k?.dong());

describe('L4-KHO-QUA', () => {
  it('chưa khai kho quà: quà trừ kho bán, hàng cùng mã đang bán giữ trước; chứng từ không nêu kho', async () => {
    await dat(BAN, AO, '5');
    const g = await gia([dong(AO, '4')]), key = g.promo.rows[0].key;
    expect((await gia([dong(AO, '4')], { selected: [key] })).promo.gifts).toMatchObject([{ qty: '1', entitled: '2', cut: 'stock' }]);
    const s = await k.ok(ban([dong(AO, '1'), tang(AO, '1')], '100000'));
    expect(await ton(BAN, AO)).toBe(3);
    expect(await khoSo('sale', s.sale_id)).toEqual([['1', ''], ['T', '']]);
    expect(await k.ok(xem(AO))).toMatchObject({ sale_kho: BAN, gift_kho: null, issue: '', items: [{ sale_qty: '3', gift_qty: '3' }] });
    expect(await ma(chuyen(AO, '1'))).toEqual([409, 'GIFT_KHO_NONE']);
  });

  it('khai kho quà: chi nhánh phải có quầy, kho không được là kho bán; một kho chỉ thuộc một chi nhánh', async () => {
    const khai = (chi_nhanh: string, kho: string) => k.goi('ql', 'POST', '/kiot/kho-qua', { chi_nhanh, kho });
    expect((await khai('CN9', KKM)).statusCode).toBe(400);
    expect((await khai('CN1', BAN)).body).toContain('đang là kho bán của quầy');
    expect((await k.goi('tn', 'POST', '/kiot/kho-qua', { chi_nhanh: 'CN1', kho: KKM })).statusCode).toBe(403);
    await k.ok(khai('CN1', KKM));
    expect((await khai('CN2', KKM)).statusCode).toBeGreaterThanOrEqual(400);
    await datLai(); // đếm được tồn kho quà dù không quầy nào bán bằng kho đó
    expect(await boTon()).toEqual([100, 5, 50, 5]);
  });

  it('quà của chương trình và quà tay trừ kho quà, hàng bán trừ kho bán; quà xét tồn kho quà, không trừ số đang bán; chứng từ nêu kho từng dòng', async () => {
    await datLai();
    const key = (await gia([dong(AO, '20')])).promo.rows[0].key;
    expect((await gia([dong(AO, '20')], { selected: [key] })).promo.gifts).toMatchObject([{ qty: '5', entitled: '10', cut: 'stock' }]);
    const s = await k.ok(ban([dong(AO, '4'), tang(QUA, '1')], '400000', { promo: { selected: [key] } }));
    expect(await boTon()).toEqual([96, 3, 50, 4]);
    expect(await khoSo('sale', s.sale_id)).toEqual([['1', BAN], ['T', KKM], ['KM-1', KKM]]);
  });

  it('kho quà thiếu hàng: không bán dù kho bán còn, không ghi gì; kho bán thiếu thì vẫn báo kho bán', async () => {
    await datLai();
    const x = await ban([dong(AO, '1'), tang(QUA, '6')], '100000');
    expect([x.statusCode, x.json().error.details]).toMatchObject([409, { code: 'STOCK_INSUFFICIENT', kho: KKM, gift: true, items: [{ item_id: QUA }] }]);
    expect((await ban([dong(AO, '101'), tang(QUA, '1')], '10100000')).json().error.details).toMatchObject({ code: 'STOCK_INSUFFICIENT', kho: BAN });
    expect(await boTon()).toEqual([100, 5, 50, 5]);
  });

  it('huỷ đơn: quà về đúng kho quà, hàng bán về kho bán', async () => {
    await datLai();
    const s = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [dong(AO, '2'), tang(AO, '1')], payments: [{ method: 'QR', amount: '200000' }], qr_wait: true }));
    expect(await boTon()).toEqual([98, 4, 50, 5]);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, { reason: 'Khách bỏ' }));
    expect(await boTon()).toEqual([100, 5, 50, 5]);
  });

  it('trả hàng: quà nguyên vẹn về kho quà, quà lỗi về kho hàng trả lại, hàng bán về kho bán; chứng từ trả nêu kho quà và kho lỗi', async () => {
    await datLai();
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/tra-hang', { branch: 'CN1', tax_code: '', bad_kho: LOI, return_days: null, accept_other: true, reason: 'thử kho lỗi' }));
    const s = await k.ok(ban([dong(AO, '2'), tang(QUA, '2')], '200000'));
    const r = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'Đổi ý', refund_method: 'TM', lines: [{ line_key: '1', qty: '1' }, { line_key: 'T', qty: '1' }] }));
    expect(r.lines.map((l: Row) => [l.line_key, l.kho])).toEqual([['1', BAN], ['T', KKM]]);
    expect(await khoSo('return', r.return_id)).toEqual([['1', ''], ['T', KKM]]);
    const b = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'Vỡ', refund_method: 'TM', lines: [{ line_key: 'T', qty: '1', condition: 'bad' }] }));
    expect(await khoSo('return', b.return_id)).toEqual([['T', LOI]]);
    expect([...await boTon(), await ton(LOI, QUA)]).toEqual([99, 5, 50, 4, 1]);
  });

  it('đổi hàng có quà ở cả hai phía: từng kho đúng số; nhiều lượt bán, đổi, chuyển cùng lúc không khoá chéo và không lệch tồn', async () => {
    await datLai();
    const cu = await k.ok(ban([dong(AO, '2'), tang(QUA, '1')], '200000'));
    const doi = (sale: Row) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: sale.sale_no, reason: 'Đổi', lines: [{ line_key: '1', qty: '2' }, { line_key: 'T', qty: '1' }] }, order: { lines: [dong(QUA, '2'), tang(AO, '1')], payments: [] } });
    await k.ok(doi(cu));
    expect(await boTon()).toEqual([100, 4, 48, 5]);
    await dat(KKM, AO, '50'); await dat(KKM, QUA, '50');
    const cus: Row[] = []; for (let i = 0; i < 4; i++) cus.push(await k.ok(ban([dong(AO, '2'), tang(QUA, '1')], '200000')));
    const truoc = await boTon(), viec = cus.flatMap((c) => [doi(c), ban([dong(QUA, '1'), tang(AO, '1')], '100000'), ban([dong(AO, '1'), tang(QUA, '1')], '100000'), chuyen(AO, '1'), chuyen(QUA, '1')]);
    expect((await Promise.all(viec)).map((r) => r.statusCode).filter((c) => c >= 300)).toEqual([]);
    const sau = await boTon();
    // mỗi vòng: đổi [+2 áo, −1 áo quà, −2 quà, +1 quà quà]; bán [−1 quà, −1 áo quà], [−1 áo, −1 quà quà]; chuyển 1 áo, 1 quà
    expect(sau.map((x, i) => x - truoc[i]!)).toEqual([0, -4, -16, 4]);
  });

  it('đổi hàng khoá tồn mọi kho một lượt theo thứ tự mã kho: đang chờ kho quà thì chưa giữ kho bán', async () => {
    await datLai();
    const cu = await k.ok(ban([dong(AO, '2')], '200000')), c = new pg.Client({ connectionString: process.env.DATABASE_URL! });
    const giu = (kho: string) => c.query('SELECT 1 FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3 FOR UPDATE NOWAIT', [A, kho, AO]);
    await c.connect();
    try {
      await c.query('BEGIN'); await giu(KKM);
      const r = k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, reason: 'Đổi', lines: [{ line_key: '1', qty: '2' }] }, order: { lines: [dong(QUA, '2'), tang(AO, '1')], payments: [] } }).then((x) => x);
      await expect.poll(async () => (await pgq("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%kiot_stock_balance%'"))[0]!.n, { timeout: 10_000 }).toBe(1);
      await giu(BAN);
      await c.query('COMMIT');
      expect((await r).statusCode).toBe(201);
    } finally { await c.end(); }
    expect(await boTon()).toEqual([100, 4, 48, 5]);
  });

  it('chuyển từ kho bán sang kho quà ở quầy: thu ngân làm được, nhận luôn, tồn đổi ngay; số 0, quá tồn kho bán, quầy chi nhánh khác thì từ chối', async () => {
    await datLai();
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/chinh-sach-ton', { value: 'allow_negative', reason: 'bán âm vẫn không được chuyển khống' }));
    const p = await k.ok(chuyen(QUA, '3'));
    expect(p).toMatchObject({ status: 'received', from_kho: BAN, to_kho: KKM, from_branch: 'CN1', to_branch: 'CN1', note: 'Chuyển hàng sang kho quà từ máy bán', total_qty: '3', total_received: '3' });
    expect(await boTon()).toEqual([100, 5, 47, 8]);
    expect(await k.ok(xem(`${QUA},${AO}`))).toMatchObject({ gift_kho: KKM, items: [{ item_id: QUA, sale_qty: '47', gift_qty: '8' }, { item_id: AO, sale_qty: '100', gift_qty: '5' }] });
    expect((await chuyen(QUA, '0')).statusCode).toBe(400);
    expect(await ma(chuyen(QUA, '48'))).toEqual([409, 'STOCK_INSUFFICIENT']);
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/chinh-sach-ton', { value: 'block', reason: 'trả lại như cũ' }));
    expect((await chuyen(QUA, '1', 'tn2')).statusCode).toBe(403);
    expect((await xem(QUA, 'tn2')).statusCode).toBe(403);
    expect(await boTon()).toEqual([100, 5, 47, 8]);
  });

  it('kho quà thành kho bán của một quầy: đơn có quà bị chặn kèm lý do, đơn không quà vẫn bán; tắt kho quà thì quà lại trừ kho bán', async () => {
    await datLai();
    await k.quay(A, `Y${k.RUN}`, KKM, 'CN1');
    expect(await ma(ban([dong(AO, '1'), tang(QUA, '1')], '100000'))).toEqual([409, 'GIFT_KHO_INVALID']);
    expect((await k.ok(xem(QUA))).issue).toContain('đang là kho bán của quầy');
    await k.ok(ban([dong(AO, '1')], '100000'));
    await pgq('DELETE FROM kiot_quay WHERE tenant_id = $1 AND code = $2', [A, `Y${k.RUN}`]);
    await pgq('UPDATE kiot_kho_qua SET dang_dung = false WHERE tenant_id = $1', [A]);
    await k.ok(ban([dong(AO, '1'), tang(QUA, '1')], '100000'));
    expect(await boTon()).toEqual([98, 5, 49, 5]);
    expect(CT).toBeTruthy();
  });
});
