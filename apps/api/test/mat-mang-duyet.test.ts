// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:08 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — duyệt đơn lập lúc mất mạng: Kế toán (đầu giả) chỉ nhận sau khi duyệt, đúng một lần; chưa duyệt thì chưa làm việc tiếp theo; ca đã chốt không đổi.
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khungMatMang, P, type Row } from './mat-mang-khung.js';
import { pgq } from './quy-khung.js';
import { connect, deliveryOf, pump, skipWait } from './gia-lap/cua-hang.js';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';

const A = 1_330_000 + (Date.now() % 9000), MIN = 60_000; // cửa hàng mới mỗi lượt: khoá bí mật nối Kế toán cũng mới
let m: Awaited<ReturnType<typeof khungMatMang>>, fake: FakeKetoan, deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
let X = '', r: Row;
const at = (phut: number) => new Date(Date.now() - phut * MIN);
/** Đơn lệch giá: máy thu 90.000, máy chủ tính 100.000. */
const lech = async (o: Row = {}, who = 'tn'): Promise<Row> => {
  const b = await m.bill(r, [{ item_id: X, qty: '1' }], o);
  b.result.lines[0].unit_price_gross = '90000'; b.result.total = '90000'; b.payments[0].amount = '90000';
  const x = await m.k.ok(m.send({ ...b, ...o.body }, who));
  expect(x).toMatchObject({ outcome: 'pending_approval', review_status: 'pending' });
  return x;
};
const list = (q = '', who = 'ql'): Promise<Row> => m.k.ok(m.k.goi(who, 'GET', `${P}/don${q}`));
const duyet = (sale_id: string, who = 'ql', body: Row = {}) => m.k.goi(who, 'POST', `${P}/don/duyet`, { sale_id, ...body });
const loi = async (x: ReturnType<typeof duyet>) => { const y = await x; return [y.statusCode, y.json().error?.details?.code]; };
const CHO = [409, 'SALE_PENDING_REVIEW'];

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  m = await khungMatMang('mmduyet', A, { khac: { tenant: A, role: 'kiot_quan_ly', branchScope: ['CNX'] } });
  X = await m.k.hang('ql', `DX${m.k.RUN}`, 'KM', '500');
  await m.aged(X);
  r = await m.range({ count: 50 });
  await pgq(`UPDATE kiot_dai_so SET issued_at = issued_at - interval '100 hours' WHERE tenant_id = $1 AND id = $2`, [A, r.range_id], true);
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(String(A), fake.url, `kt_bi_mat_${randomBytes(12).toString('hex')}`);
  await m.k.ok(m.k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử duyệt đơn mất mạng' }));
}, 120_000);
afterAll(async () => { await m?.k.dong(); await fake?.stop(); });

describe('P-OFF — duyệt đơn lập lúc mất mạng', () => {
  it('chưa duyệt thì Kế toán chưa nhận gì; duyệt xong nhận đúng một lần, đúng số đã thu; duyệt lại không gửi thêm', async () => {
    const s = await lech(), giao = async () => { await pump(String(A)); await skipWait(String(A)); await deliver(String(A)); };
    await giao();
    expect([await m.events(s.sale_id), await deliveryOf(String(A), s.sale_id), fake.created.get(`${s.sale_id}@1`)]).toEqual([0, undefined, undefined]);
    const [one, two] = await Promise.all([m.k.ok(duyet(s.sale_id, 'ql', { note: 'giá cũ, đã xem' })), m.k.ok(duyet(s.sale_id, 'ql', { note: 'lần hai' }))]);
    expect(one).toEqual(two);
    expect(one).toMatchObject({ sale_id: s.sale_id, review_status: 'approved', decided_by_name: 'ql', total: '90000', recomputed_total: '100000' });
    expect(await m.k.ok(duyet(s.sale_id))).toEqual(one);
    await giao(); await giao();
    expect(await m.events(s.sale_id)).toBe(1);
    expect(await deliveryOf(String(A), s.sale_id)).toMatchObject({ status: 'posted', version: 1, sent_count: 1 });
    expect(fake.created.get(`${s.sale_id}@1`)).toBe(1);
    const sent = (await pgq(`SELECT payload FROM kiot_accounting_delivery WHERE doc_ref = $1`, [s.sale_id]))[0]!.payload;
    expect(JSON.stringify(sent)).toContain('90000');
    expect(JSON.stringify(sent)).not.toContain('100000');
  });

  it('chỉ quản lý trong chi nhánh duyệt được; đơn khớp và đơn có mạng không có gì để duyệt', async () => {
    const s = await lech(), khop = await m.k.ok(m.send(await m.bill(r, [{ item_id: X, qty: '1' }]))), mang = await m.k.ban('tn', m.Q, X, [{ method: 'TM', amount: '100000' }]);
    expect((await duyet(s.sale_id, 'tn')).statusCode).toBe(403);
    expect((await duyet(s.sale_id, 'khac')).statusCode).toBe(403);
    expect(await loi(duyet(khop.sale_id))).toEqual([409, 'OFFLINE_NOT_PENDING']);
    expect((await duyet(mang.sale_id)).statusCode).toBe(404);
    expect(await m.events(s.sale_id)).toBe(0);
  });

  it('chờ duyệt thì xem được nhưng không trả, đổi, huỷ, sửa hình thức, chuyển bill Z, gửi thuế; duyệt xong làm được', async () => {
    const s = await lech(), path = `/kiot/ban-hang/${s.sale_id}`, don = await m.k.ok(m.k.goi('ql', 'GET', path)), back = { sale_no: s.sale_no, reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: '1' }] };
    expect(don.offline).toMatchObject({ printed_no: s.printed_no, cashier_name: 'tn', sent_by_name: 'tn', seller_unverified: false, review_status: 'pending', reasons: s.reasons });
    const tra = () => m.k.goi('ql', 'POST', '/kiot/tra-hang', { quay: m.Q, refund_method: 'TM', ...back });
    const sua = () => m.k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id: don.payments[0].origin_id, lines: [{ method: 'CK', amount: '90000' }], reason: 'khách chuyển khoản' });
    const thue = () => m.k.goi('ql', 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: {} });
    expect(await loi(tra())).toEqual(CHO);
    expect(await loi(m.k.goi('ql', 'POST', '/kiot/doi-hang', { quay: m.Q, return: back, order: { lines: [{ line_key: '1', item_id: X, qty: '1' }], payments: [{ method: 'TM', amount: '10000' }] } }))).toEqual(CHO);
    expect(await loi(m.k.goi('ql', 'POST', `${path}/huy`, { reason: 'thử' }))).toEqual(CHO);
    expect(await loi(sua())).toEqual(CHO);
    expect(await loi(m.k.goi('ql', 'POST', `${path}/dong/1/bill-z`))).toEqual(CHO);
    expect(await loi(thue())).toEqual(CHO);
    expect(await loi(m.k.goi('ql', 'POST', `/kiot/hoa-don/don/${s.sale_id}/gui-lai`))).toEqual(CHO);
    expect((await m.k.ok(m.k.goi('ql', 'GET', `/kiot/tra-hang/chuan-bi?sale_no=${s.sale_no}&quay=${m.Q}`))).blocks).toEqual([expect.objectContaining({ code: 'SALE_PENDING_REVIEW', approvable: false })]);
    expect(await m.k.ok(m.k.goi('ql', 'GET', path))).toEqual(don); // không việc nào để lại dấu vết
    await m.k.ok(duyet(s.sale_id));
    expect((await sua()).statusCode).toBe(200);
    expect((await thue()).statusCode).toBeLessThan(300);
    expect((await tra()).statusCode).toBe(201);
    const mang = await m.k.ban('tn', m.Q, X, [{ method: 'TM', amount: '100000' }]);
    expect((await m.k.ok(m.k.goi('ql', 'GET', `/kiot/ban-hang/${mang.sale_id}`))).offline).toBeNull();
  });

  it('danh sách: chờ duyệt đứng trước, lật trang đủ, lọc theo trạng thái, người bán chưa kiểm, chữ tìm và phạm vi', async () => {
    const xong = await lech(), cho = await lech({ body: { seller_unverified: true } }); await m.k.ok(duyet(xong.sale_id));
    const all: Row[] = []; let cursor = '';
    do { const p = await list(`?status=all&limit=2${cursor && `&cursor=${cursor}`}`); all.push(...p.items); cursor = p.next_cursor ?? ''; } while (cursor);
    const n = (await pgq(`SELECT count(*)::int AS n, count(*) FILTER (WHERE review_status = 'pending')::int AS p FROM kiot_don_mat_mang WHERE tenant_id = $1`, [A]))[0]!;
    expect([all.length, new Set(all.map((x) => x.sale_id)).size]).toEqual([n.n, n.n]);
    const first = all.findIndex((x) => x.review_status !== 'pending');
    expect([first, all.slice(first).some((x) => x.review_status === 'pending')]).toEqual([n.p, false]);
    const p = await list();
    expect([p.pending, p.items.every((x: Row) => x.review_status === 'pending')]).toEqual([n.p, true]);
    expect((await list('?unverified=true')).items.map((x: Row) => x.sale_id)).toContain(cho.sale_id);
    expect((await list(`?status=all&q=${xong.sale_no}`)).items).toEqual([expect.objectContaining({ sale_id: xong.sale_id, review_status: 'approved', branch: 'CN01', cashier_name: 'tn' })]);
    expect(await list('?status=all', 'khac')).toEqual({ items: [], next_cursor: null, pending: 0 });
    expect((await m.k.goi('khac', 'GET', `${P}/don?branch=CN01`)).statusCode).toBe(403);
    expect((await list('?status=all&from=2020-01-01&to=2020-01-02')).items).toEqual([]);
    // quầy gán người: thu ngân ngoài danh sách không thấy, người có quyền duyệt vẫn thấy
    await pgq(`INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, 'user:tn', 'test')`, [A, m.Q]);
    expect([(await list('', 'tn2')).pending, (await list('', 'tn')).pending, (await list()).pending]).toEqual([0, n.p, n.p]);
    await pgq(`DELETE FROM kiot_quay_nguoi WHERE tenant_id = $1 AND quay = $2`, [A, m.Q]);
  });

  it('chốt ca còn đơn chưa gửi phải khai lý do; đơn gửi bù sau khi chốt không đổi biên bản, không vào ca mới', async () => {
    const mo = (): Promise<Row> => m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/mo', { quay: m.Q, opening_cash: '0' })), chot = (ca: Row, body: Row) => m.k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: ca.ca_id, ...body }), xem = (ca: Row) => m.k.goi('ql', 'GET', `/kiot/ca/xem?ca_id=${ca.ca_id}`);
    const ca = await mo();
    await pgq(`UPDATE kiot_ca SET opened_at = opened_at - interval '2 hours' WHERE id = $1`, [ca.ca_id], true);
    const dau = await m.k.ok(m.send(await m.bill(r, [{ item_id: X, qty: '1' }], { at: at(30) })));
    expect(dau.ca_id).toBe(ca.ca_id);
    const truoc = await m.k.ok(m.k.goi('tn', 'GET', `/kiot/ca?quay=${m.Q}`)), tien = truoc.expected_cash;
    expect(await loi(xem(ca))).toEqual([409, 'SHIFT_NOT_CLOSED']);
    expect((await chot(ca, { counted_cash: tien, offline_pending: { count: 2, total: '190000' } })).statusCode).toBe(400);
    expect((await chot(ca, { counted_cash: tien, offline_pending: { count: 2, total: '190000', reason: '  a ' } })).statusCode).toBe(400);
    const bb = await m.k.ok(chot(ca, { counted_cash: tien, offline_pending: { count: 2, total: '190000', reason: 'mạng chưa có lại' } }));
    expect(bb).toMatchObject({ order_count: truoc.order_count, difference: '0', offline_pending: { count: 2, total: '190000', reason: 'mạng chưa có lại' } });
    expect((await m.k.ok(xem(ca))).late_offline).toEqual({ count: 0, total: '0', by_payment: [] });
    const moi = await mo(), khop = await m.k.ok(m.send(await m.bill(r, [{ item_id: X, qty: '1' }], { at: at(20) }))), sai = await lech({ at: at(10) });
    expect([khop.ca_id, sai.ca_id]).toEqual([ca.ca_id, ca.ca_id]);
    expect(await m.k.ok(xem(ca))).toEqual({ ...bb, late_offline: { count: 2, total: '190000', by_payment: [{ method: 'TM', amount: '190000' }] }, after_close: { count: 0, total: '0', by_payment: [] } });
    expect(await m.k.ok(m.k.goi('tn', 'GET', `/kiot/ca?quay=${m.Q}`))).toMatchObject({ ca_id: moi.ca_id, order_count: 0, expected_cash: '0' });
    expect((await m.k.ok(chot(moi, { counted_cash: '0', offline_pending: { count: 0, total: '0' } }))).offline_pending).toBeNull();
    expect((await xem({ ca_id: '999999999999' })).statusCode).toBe(404);
  });

  it('giờ máy bán nhanh vài phút: đơn vẫn nằm trong ca đang mở', async () => {
    const ca = await m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/mo', { quay: m.Q, opening_cash: '0' })) as Row;
    expect(await m.k.ok(m.send(await m.bill(r, [{ item_id: X, qty: '1' }], { at: at(-3) })))).toMatchObject({ outcome: 'posted', ca_id: ca.ca_id });
    expect((await m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: ca.ca_id, counted_cash: '100000' })))).toMatchObject({ order_count: 1, difference: '0' });
  });

  it('gửi bù và chốt ca cùng lúc: đơn nằm trong biên bản hoặc ở phần gửi sau, không mất, không tính hai lần', async () => {
    for (let i = 0; i < 4; i++) {
      const ca = await m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/mo', { quay: m.Q, opening_cash: '0' })) as Row;
      const b = await m.bill(r, [{ item_id: X, qty: '1' }], { at: new Date() });
      const [bb] = await Promise.all([m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: ca.ca_id, counted_cash: '0' })), m.k.ok(m.send(b))]);
      expect(bb.order_count + (await m.k.ok(m.k.goi('ql', 'GET', `/kiot/ca/xem?ca_id=${ca.ca_id}`))).late_offline.count).toBe(1);
    }
  });

  it('đơn đang ghi dở lúc chốt ca: chốt ca chờ rồi tính cả đơn đó', async () => {
    const ca = await m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/mo', { quay: m.Q, opening_cash: '0' })) as Row, lock = new pg.Client({ connectionString: process.env.DATABASE_URL! });
    const b = await m.bill(r, [{ item_id: X, qty: '1' }], { at: new Date() });
    await lock.connect();
    try {
      // giữ dòng tồn để đơn gửi bù dừng giữa chừng, sau khi đã nhìn ca
      await lock.query('BEGIN'); await lock.query(`SELECT 1 FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 FOR UPDATE`, [A, X]);
      const gui = m.k.ok(m.send(b)); await new Promise((x) => { setTimeout(x, 800); });
      const chot = m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: ca.ca_id, counted_cash: '100000' })); await new Promise((x) => { setTimeout(x, 800); });
      await lock.query('COMMIT');
      const [, bb] = await Promise.all([gui, chot]);
      expect(bb).toMatchObject({ order_count: 1, difference: '0' });
    } finally { await lock.end(); }
  });
});
