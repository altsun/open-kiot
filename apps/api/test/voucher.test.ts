// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [[2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — voucher cửa hàng và voucher hãng: phát, nạp, dùng ở quầy, tự phát lần mua sau, thu hồi, báo cáo, qua API thật trên PostgreSQL thử.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_190_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '', MU = '';
type Row = Record<string, any>;
const BA = '0979000001', NAM = '0979000002', TU = '0979000003';
const dong = (qty: string, item = AO) => [{ line_key: '1', item_id: item, qty }];
const than = (qty: string, phone?: string, them: Row = {}): Row => ({ quay: Q, lines: dong(qty), ...(phone ? { partner_phone: phone, partner_name: `Khách ${phone}` } : {}), ...them });
const banThu = (qty: string, tien: string, phone?: string, them: Row = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', { payments: tien === '0' ? [] : [{ method: 'TM', amount: tien }], ...than(qty, phone, them) });
const ban = (qty: string, tien: string, phone?: string, them: Row = {}): Promise<Row> => k.ok(banThu(qty, tien, phone, them));
const gia = (qty: string, phone?: string, them: Row = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: dong(qty), ...(phone ? { partner_phone: phone } : {}), ...them }));
const don = (s: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
const tuChoi = async (r: ReturnType<typeof banThu>) => { const x = await r; return [x.statusCode, JSON.parse(x.body).error?.details?.code ?? x.body]; };
let n = 0;
const luuThu = (o: Row) => k.goi('ql', 'POST', '/kiot/voucher/dot', { code: `D${++n}`, name: `Đợt ${n}`, kind: 'cash', issuer: 'shop', discount_value: '50000', valid_from: day(0), ...o });
const luu = (o: Row = {}): Promise<Row> => k.ok(luuThu(o));
const phat = (id: string, o: Row): Promise<Row> => k.ok(k.goi('ql', 'POST', `/kiot/voucher/dot/${id}/ma`, o));
const maCho = async (c: Row, phone: string, per_phone = 1): Promise<string[]> => (await phat(c.id, { mode: 'generate', phones: [phone], per_phone })).created.map((x: Row) => x.code);
const tra = (q: string): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/voucher/ma?q=${q}`));
const maCua = async (code: string) => (await tra(code)).codes[0];
const traHang = (s: Row, qty: string): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: '1', qty }], reason: 'Khách đổi ý' }));

beforeAll(async () => {
  k = await khung('kiotvou', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `VQ${k.RUN}`;
  await k.quay(A, Q, `KV${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KV${k.RUN}`, '1000');
  MU = await k.hang('ql', `MU${k.RUN}`, `KV${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-VOUCHER đợt phát và mã', () => {
  it('đợt khai sai bị báo đúng chỗ; thu ngân không quản lý được; mã đợt không trùng; đã phát mã thì khoá mức giảm', async () => {
    const sai = await luuThu({ kind: 'next_purchase', issuer: 'brand', discount_type: 'percent', discount_value: '101', valid_to: day(-1), auto_rule: { items: [AO], min_qty: '0' } });
    expect(JSON.parse(sai.body).error.details.findings.map((f: Row) => f.field)).toEqual(['discount_value', 'brand_partner', 'payment_method', 'item_ids', 'valid_to', 'auto_rule.min_qty']);
    expect(await tuChoi(luuThu({ kind: 'next_purchase', item_ids: ['01HZZZZZZZZZZZZZZZZZZZZZZZ'] }) as never)).toEqual([400, 'ITEM_UNKNOWN']);
    expect((await k.goi('tn', 'POST', '/kiot/voucher/dot', { code: 'X', name: 'X', kind: 'cash', issuer: 'shop', discount_value: '1', valid_from: day(0) })).statusCode).toBe(403);
    const c = await luu({ code: 'tet', name: 'Tết' }), sua = (o: Row) => luuThu({ id: c.id, code: 'TET', name: 'Tết 2027', ...o });
    expect([c.code, c.stats]).toEqual(['TET', { issued: 0, active: 0, used: 0, expired: 0, revoked: 0, amount: '0' }]);
    expect(await tuChoi(luuThu({ code: 'TET' }) as never)).toEqual([409, 'VOUCHER_CAMPAIGN_EXISTS']);
    expect((await k.ok(sua({ discount_value: '40000' }))).discount_value).toBe('40000');
    await maCho(c, BA);
    expect(await tuChoi(sua({ discount_value: '50000' }) as never)).toEqual([409, 'VOUCHER_CAMPAIGN_ISSUED']);
    expect(await k.ok(sua({ discount_value: '40000.00', status: 'stopped', valid_to: day(9) }))).toMatchObject({ name: 'Tết 2027', status: 'stopped', valid_to: day(9), stats: { issued: 1, active: 1 } });
    expect(await tuChoi(k.goi('ql', 'POST', `/kiot/voucher/dot/${c.id}/ma`, { mode: 'batch', qty: 1 }) as never)).toEqual([409, 'VOUCHER_CAMPAIGN_STOPPED']);
    expect((await k.ok(k.goi('ql', 'GET', '/kiot/voucher/dot?q=2027&status=stopped'))).campaigns.map((x: Row) => x.id)).toEqual([c.id]);
  });

  it('phát theo SĐT, theo lô, nạp mã: dòng hỏng bỏ qua kèm lý do; hạn theo số ngày dùng; thu hồi chỉ mã chưa dùng', async () => {
    const c = await luu({ valid_days: 3, valid_to: day(30) });
    const g = await phat(c.id, { mode: 'generate', phones: ['+84 979 000 001', BA, '123'], per_phone: 2 });
    expect([g.created.map((x: Row) => x.phone), g.skipped]).toEqual([[BA, BA], [{ row: 3, code: '', phone: '123', reason: 'BAD_PHONE' }, { row: 4, code: '', phone: '123', reason: 'BAD_PHONE' }]]);
    expect(await maCua(g.created[0].code)).toMatchObject({ status: 'active', origin: 'generate', expires_on: day(2), used_sale_no: null, amount: null });
    const lo = (await phat(c.id, { mode: 'batch', qty: 3, prefix: 'lo' })).created;
    expect(lo.every((x: Row) => /^LO[A-HJ-NP-Z2-9]{9}$/.test(x.code) && x.phone === '')).toBe(true);
    const M = `IN${k.RUN}`, nap = await phat(c.id, { mode: 'import', rows: [{ code: `${M}-1`.toLowerCase(), phone: NAM }, { code: `${M}-1` }, { code: 'a b' }, { code: `${M}-2`, phone: '99' }, { code: lo[0].code }, { code: `${M}-3` }] });
    expect([nap.created, nap.skipped.map((x: Row) => [x.row, x.reason])]).toEqual([[{ code: `${M}-1`, phone: NAM }, { code: `${M}-3`, phone: '' }], [[2, 'DUPLICATE'], [3, 'BAD_CODE'], [4, 'BAD_PHONE'], [5, 'EXISTS']]]);
    expect((await tra(BA)).codes.length).toBeGreaterThanOrEqual(2);
    const thu = (code: string) => k.goi('ql', 'POST', '/kiot/voucher/ma/thu-hoi', { code, reason: 'In nhầm' });
    expect(await k.ok(thu(`${M}-3`.toLowerCase()))).toEqual({ code: `${M}-3`, status: 'revoked' });
    expect(await tuChoi(thu(`${M}-3`) as never)).toEqual([409, 'VOUCHER_REVOKED']);
    expect(await tuChoi(banThu('1', '50000', BA, { vouchers: [`${M}-3`] }))).toEqual([409, 'VOUCHER_REVOKED']);
    expect((await k.ok(k.goi('ql', 'GET', `/kiot/voucher/bao-cao?campaign_id=${c.id}`))).campaign.stats).toEqual({ issued: 7, active: 6, used: 0, expired: 0, revoked: 1, amount: '0' });
  });
});

describe('L2-VOUCHER dùng ở quầy', () => {
  it('voucher cửa hàng giảm vào dòng sau khuyến mại; báo voucher khách đang có kèm lý do; mỗi mã một lần, đúng khách', async () => {
    const c = await luu({ min_order: '150000' }), [v] = await maCho(c, TU), pt = await luu({ discount_type: 'percent', discount_value: '10', max_discount: '15000', kind: 'next_purchase', item_ids: [MU] }), [p] = await maCho(pt, TU);
    const g0 = (await gia('1', TU)).vouchers;
    expect(g0.owned.map((x: Row) => [x.code, x.block])).toEqual([[v, 'VOUCHER_MIN_ORDER'], [p, 'VOUCHER_NOT_APPLICABLE']]);
    expect(g0.owned[0].message).toContain('150.000đ');
    expect(await gia('1')).toMatchObject({ vouchers: null });
    const g = await gia('2', TU, { vouchers: [v!.toLowerCase(), v] });
    expect([g.totals.total, g.lines[0].discount_gross, g.vouchers.used, g.vouchers.due, g.vouchers.owned.map((x: Row) => x.code)]).toEqual(['150000', '50000', [{ code: v, name: c.name, issuer: 'shop', amount: '50000' }], '150000', [p]]);
    for (const [phone, ma, loi] of [[NAM, v, 'VOUCHER_NOT_OWNER'], [undefined, v, 'VOUCHER_NEED_CUSTOMER'], [TU, 'KHONGCO', 'VOUCHER_NOT_FOUND'], [TU, p, 'VOUCHER_NOT_APPLICABLE']] as const) {
      const x = await gia('2', phone, { vouchers: [ma] });
      expect([x.totals.total, x.vouchers.used, x.vouchers.errors[0].error]).toEqual(['200000', [], loi]);
      expect(await tuChoi(banThu('2', '200000', phone, { vouchers: [ma] }))).toEqual([409, loi]);
    }
    const s = await ban('2', '150000', TU, { vouchers: [v] });
    expect([s.totals.total, s.paid_total, s.vouchers, (await don(s)).vouchers]).toEqual(['150000', '150000', { used: [{ code: v, name: c.name, issuer: 'shop', amount: '50000' }], issued: [] }, s.vouchers]);
    expect(await tuChoi(banThu('2', '150000', TU, { vouchers: [v] }))).toEqual([409, 'VOUCHER_USED']);
    expect((await gia('2', TU, { vouchers: [v] })).vouchers.errors[0].message).toContain(s.sale_no);
    expect(await maCua(v!)).toMatchObject({ status: 'used', used_sale_no: s.sale_no, used_sale_id: s.sale_id, amount: '50000' });
    const m = await ban('0', '0', TU, { lines: [{ line_key: '1', item_id: AO, qty: '1' }, { line_key: '2', item_id: MU, qty: '2' }], vouchers: [p], payments: [{ method: 'TM', amount: '285000' }] });
    expect(m.lines.map((l: Row) => l.discount_gross)).toEqual(['0', '15000']);
  });

  it('voucher hãng là dòng thanh toán: doanh thu giữ nguyên, khách trả phần còn lại; không sửa được hình thức của dòng đó', async () => {
    const h = await luu({ issuer: 'brand', brand_partner: 'NCC-HANG', payment_method: 'VC-HANG', discount_value: '70000' }), [h1, h2, h3] = await maCho(h, NAM, 3), [v] = await maCho(await luu({ discount_value: '30000' }), NAM);
    const g = await gia('1', NAM, { vouchers: [h1, v] });
    expect([g.totals.total, g.vouchers.brand_paid, g.vouchers.due, g.vouchers.used.map((x: Row) => x.amount)]).toEqual(['70000', '70000', '0', ['30000', '70000']]);
    expect(await tuChoi(banThu('1', '100000', NAM, { vouchers: [h1] }))).toEqual([400, 'PAYMENT_MISMATCH']);
    const s = await ban('1', '30000', NAM, { vouchers: [h1] }), d = await don(s);
    expect([s.totals.total, s.paid_total, s.payment_status, s.payments.map((p: Row) => [p.method, p.amount])]).toEqual(['100000', '100000', 'paid', [['TM', '30000'], ['VOUCHER', '70000']]]);
    expect(d.payments.map((p: Row) => [p.method, p.amount])).toEqual([['TM', '30000'], ['VOUCHER', '70000']]);
    expect(await pgq("SELECT reference, u.payment_method FROM kiot_sale_payment p JOIN kiot_sale_voucher u ON u.sale_id = p.sale_id AND u.code = p.reference WHERE p.tenant_id = $1 AND method_code = 'VOUCHER'", [A])).toEqual([{ reference: h1, payment_method: 'VC-HANG' }]);
    const sua = (i: number, amount: string) => k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id: d.payments[i].origin_id, lines: [{ method: 'CK', amount }], reason: 'nhầm' });
    expect(await tuChoi(sua(1, '70000') as never)).toEqual([409, 'PAYMENT_VOUCHER']);
    expect((await k.ok(sua(0, '30000'))).changed).toBe(true);
    const het = await ban('1', '0', NAM, { vouchers: [h2, v] });
    expect([het.totals.total, het.paid_total, het.payment_status, het.payments.length]).toEqual(['70000', '70000', 'paid', 1]);
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử ghi nợ' }));
    expect(await ban('1', '0', NAM, { vouchers: [h3], debt: '30000' })).toMatchObject({ paid_total: '70000', debt: '30000', payment_status: 'partially_paid' });
  });

  it('mỗi khách dùng tối đa số mã của đợt, tính cả trong một đơn và khi hai quầy bán cùng lúc; khác cửa hàng thì không dùng', async () => {
    const c = await luu({ per_customer: 1, discount_value: '1000' }), [a, b, d] = await maCho(c, BA, 3);
    expect((await gia('1', BA, { vouchers: [a, b] })).vouchers).toMatchObject({ used: [{ code: a }], errors: [{ code: b, error: 'VOUCHER_LIMIT' }] });
    const r = await Promise.all([a, b, d].map((x) => banThu('1', '99000', BA, { vouchers: [x] })));
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409, 409]);
    const [x] = await maCho(await luu({ branches: ['CN9'] }), BA);
    expect(await tuChoi(banThu('1', '50000', BA, { vouchers: [x] }))).toEqual([409, 'VOUCHER_BRANCH']);
    const [y] = await maCho(await luu({ discount_value: '1000' }), BA), hai = await Promise.all([1, 2].map(() => banThu('1', '99000', BA, { vouchers: [y] })));
    expect(hai.map((z) => z.statusCode).sort()).toEqual([201, 409]);
  });

  it('đơn chờ tiền QR giữ mã, phần voucher hãng tính là đã thu; huỷ đơn thì mã dùng lại được', async () => {
    const [h] = await maCho(await luu({ issuer: 'brand', brand_partner: 'NCC', payment_method: 'VC', discount_value: '40000' }), TU);
    const cho = () => ban('1', '0', TU, { vouchers: [h], payments: [{ method: 'QR', amount: '60000' }], qr_wait: true }), a = await cho();
    expect([a.paid_total, a.payment_status, a.qr.amount, a.payments.map((p: Row) => p.method)]).toEqual(['40000', 'partially_paid', '60000', ['VOUCHER']]);
    expect(await tuChoi(banThu('1', '60000', TU, { vouchers: [h] }))).toEqual([409, 'VOUCHER_USED']);
    expect((await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${a.sale_id}/huy`, {}))).refund_due).toBe('0');
    expect(await maCua(h!)).toMatchObject({ status: 'active', used_sale_no: null, amount: null });
    const b = await cho();
    expect(await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${b.sale_id}/qr/xac-nhan`, { amount: '60000' }))).toMatchObject({ paid_total: '100000', payment_status: 'paid' });
    expect((await pgq('SELECT string_agg(l.action, \',\' ORDER BY l.id) AS a FROM kiot_voucher_log l JOIN kiot_voucher_code v ON v.id = l.code_id WHERE v.code = $1', [h]))[0]!.a).toBe('issue,use,release,use');
  });
});

describe('L2-VOUCHER lần mua sau', () => {
  it('mua đủ số lượng thì tự phát cho SĐT của khách; trả còn dưới mức hoặc trả hết thì thu hồi mã chưa dùng, mã đã dùng giữ nguyên', async () => {
    const c = await luu({ kind: 'next_purchase', item_ids: [MU], valid_days: 10, auto_rule: { items: [AO], min_qty: '3' } });
    const cua = (s: Row) => s.vouchers.issued.filter((v: Row) => v.name === c.name), P = '0979000009';
    expect([cua(await ban('2', '200000', P)), cua(await ban('3', '300000'))]).toEqual([[], []]);
    const s = await ban('5', '500000', P), [v] = cua(s);
    expect(v).toEqual({ code: expect.stringMatching(/^L[A-HJ-NP-Z2-9]{9}$/), name: c.name, issuer: 'shop', kind: 'next_purchase', discount_type: 'amount', discount_value: '50000', max_discount: '0', min_order: '0', expires_on: day(9) });
    await traHang(s, '2');
    expect((await maCua(v.code)).status).toBe('active');
    const r = await traHang(s, '1');
    expect(await maCua(v.code)).toMatchObject({ status: 'revoked', issued_sale_no: s.sale_no, revoke_reason: `Trả hàng đơn ${s.sale_no} (phiếu ${r.return_no})` });
    const s2 = await ban('3', '300000', P), v2 = cua(s2)[0].code;
    expect((await ban('1', '50000', P, { lines: dong('1', MU), vouchers: [v2] })).vouchers.used).toHaveLength(1);
    await traHang(s2, '3');
    expect((await maCua(v2)).status).toBe('used');
    const q = await ban('3', '0', P, { payments: [{ method: 'QR', amount: '300000' }], qr_wait: true });
    expect(cua(q)).toEqual([]);
    expect(cua(await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${q.sale_id}/qr/xac-nhan`, { amount: '300000' })))).toHaveLength(1);
    // đổi hàng: mã của đơn gốc bị thu hồi thì không dùng được cho đơn mới
    const s3 = await ban('3', '300000', P), v3 = cua(s3)[0].code, ex = await k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s3.sale_no, lines: [{ line_key: '1', qty: '3' }], reason: 'Đổi' }, order: { lines: dong('4', MU), vouchers: [v3], payments: [{ method: 'TM', amount: '50000' }] } });
    expect([ex.statusCode, JSON.parse(ex.body).error.details.code]).toEqual([409, 'VOUCHER_REVOKED']);
    // đợt bỏ điều kiện tự phát sau khi đã phát: trả hết vẫn thu hồi
    const c2 = { code: 'BODK', name: 'Bỏ điều kiện', auto_rule: { items: [MU], min_qty: '1' } }, d2 = await luu(c2), s4 = await ban('1', '100000', P, { lines: dong('1', MU) }), v4 = s4.vouchers.issued.find((v: Row) => v.name === d2.name).code;
    await luu({ ...c2, id: d2.id, auto_rule: null });
    await traHang(s4, '1');
    expect((await maCua(v4)).status).toBe('revoked');
    const bc = await k.ok(k.goi('ql', 'GET', `/kiot/voucher/bao-cao?campaign_id=${c.id}&from=${day(0)}&to=${day(0)}`));
    expect([bc.branches, bc.total, (await k.ok(k.goi('ql', 'GET', `/kiot/voucher/bao-cao?campaign_id=${c.id}&from=${day(1)}`))).total.uses]).toEqual([[{ branch: 'CN1', uses: 1, amount: '50000', sales: '50000' }], { uses: 1, amount: '50000' }, 0]);
  });
});

describe('L2-VOUCHER ca biên', () => {
  it('đợt hết hạn không phát thêm; khách có mã mà không có SĐT không thấy mã phát theo lô của người khác', async () => {
    const cu = await luu({ valid_from: day(-9), valid_to: day(-1) });
    expect(await tuChoi(k.goi('ql', 'POST', `/kiot/voucher/dot/${cu.id}/ma`, { mode: 'batch', qty: 1 }) as never)).toEqual([409, 'VOUCHER_CAMPAIGN_EXPIRED']);
    await phat((await luu()).id, { mode: 'batch', qty: 1 });
    await pgq("INSERT INTO cc_partners (id, tenant_id, code, name, kind, created_by) VALUES ($2, $1, 'KHONGSDT', 'Khách không số', 'customer', 'test')", [A, `01HZZZZZZZZZZZZZZZZZZZ${String(A).slice(-4)}`]);
    expect((await gia('1', undefined, { partner_code: 'KHONGSDT' })).vouchers).toBeNull();
  });

  it('đơn tối thiểu xét trên tổng sau khuyến mại, trước voucher đổi điểm; hai loại voucher trừ nối tiếp', async () => {
    const P = '0979000010', s = await ban('1', '100000', P), [v] = await maCho(await luu({ min_order: '100000', discount_type: 'percent', discount_value: '10' }), P);
    await pgq("INSERT INTO kiot_point_voucher (tenant_id, code, name, partner_code, discount_type, discount_value, issued_sale_id) SELECT $1, 'DIEM-1', 'Giảm 20k', $2, 'amount', 20000, id FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $3", [A, P, s.sale_id]);
    const x = await ban('1', '72000', P, { promo: { coupons: ['DIEM-1'] }, vouchers: [v] });
    expect([x.lines[0].discount_gross, x.loyalty.vouchers_used.map((u: Row) => u.amount), x.vouchers.used.map((u: Row) => u.amount)]).toEqual(['28000', ['20000'], ['8000']]);
  });

  it('đổi hàng khoá mã voucher trước khi khoá kho: đang có đơn khác giữ mã thì chưa giữ tồn', async () => {
    const P = '0979000011', s = await ban('1', '100000', P), [v] = await maCho(await luu({ discount_value: '1000' }), P);
    const c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM kiot_voucher_code WHERE tenant_id = $1 AND code = $2 FOR UPDATE', [A, v]);
      const cho = k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Đổi' }, order: { lines: dong('2', MU), vouchers: [v], payments: [{ method: 'TM', amount: '99000' }] } }).then((x) => x);
      await new Promise((ok) => setTimeout(ok, 700));
      expect((await c.query('SELECT 1 FROM kiot_stock_balance WHERE tenant_id = $1 FOR UPDATE NOWAIT', [A])).rowCount).toBeGreaterThan(0);
      await c.query('COMMIT');
      const kq = await cho; expect([kq.statusCode, kq.json().data?.sale.vouchers.used.length]).toEqual([201, 1]);
    } finally { await c.end(); }
  });
});
