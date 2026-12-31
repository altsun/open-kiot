// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-31 07:11 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET — ai duyệt được đơn lập lúc mất mạng (chủ dự án quyết 30/12/2026), và đơn lập sau khi chốt ca phải tới tay quản lý (MM-3).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khungMatMang, P, type Row } from './mat-mang-khung.js';
import { pgq } from './quy-khung.js';

const A = 1_340_000 + (Date.now() % 9000), B = A + 10_000, MIN = 60_000;
let m: Awaited<ReturnType<typeof khungMatMang>>, X = '';
const dai: Record<string, Row> = {};
/** Dải số cấp từ lâu, để lập đơn ở giờ đã qua. */
const daiCua = async (who: string): Promise<Row> => {
  const r = await m.range({ count: 50, device: `may-${who}` }, who);
  await pgq(`UPDATE kiot_dai_so SET issued_at = issued_at - interval '100 hours' WHERE tenant_id = $1 AND id = $2`, [A, r.range_id], true);
  return (dai[who] = r);
};
/** Đơn do `ban` lập, `gui` gửi bù; máy thu 90.000, máy chủ tính 100.000. */
const lech = async (ban: string, gui = ban): Promise<Row> => {
  const b = await m.bill(dai[ban] ?? (await daiCua(ban)), [{ item_id: X, qty: '1' }]);
  b.result.lines[0].unit_price_gross = '90000'; b.result.total = '90000'; b.payments[0].amount = '90000';
  const x = await m.k.ok(m.send(b, gui));
  expect(x).toMatchObject({ review_status: 'pending', cashier: { id: `user:${ban}` }, sent_by: { id: `user:${gui}` } });
  return x;
};
const duyet = (s: Row, who: string) => m.k.goi(who, 'POST', `${P}/don/duyet`, { sale_id: s.sale_id });
const ma = async (s: Row, who: string) => { const x = await duyet(s, who); return [x.statusCode, x.json().error?.details?.code]; };
const dong = async (s: Row, who: string): Promise<Row> => (await m.k.ok(m.k.goi(who, 'GET', `${P}/don?status=all&q=${s.sale_no}`))).items[0];

beforeAll(async () => {
  const ql = { tenant: A, role: 'kiot_quan_ly' as const }, kt = { tenant: A, role: 'kiot_ke_toan' as const };
  m = await khungMatMang('mmnd', A, { ql2: ql, kt, ktcn: { ...kt, branchScope: ['CN01'] }, ktxa: { ...kt, branchScope: ['CNX'] }, qlxa: { ...ql, branchScope: ['CNX'] }, qlb: { ...ql, tenant: B }, ktb: { ...kt, tenant: B } });
  X = await m.k.hang('ql', `NX${m.k.RUN}`, 'KM', '500');
  await m.aged(X);
}, 120_000);
afterAll(async () => { await m?.k.dong(); });

describe('P-OFF — người duyệt đơn lập lúc mất mạng', () => {
  it('đơn lập sau khi chốt ca, trước khi mở ca mới: hiện ở biên bản ca vừa chốt; bắt buộc mở ca thì còn chờ duyệt', async () => {
    const mo = (): Promise<Row> => m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/mo', { quay: m.Q, opening_cash: '0' })), chot = (ca: Row) => m.k.ok(m.k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: ca.ca_id, counted_cash: '0' }));
    const xem = async (ca: Row) => { const x = await m.k.ok(m.k.goi('kt', 'GET', `/kiot/ca/xem?ca_id=${ca.ca_id}`)); return [x.late_offline.count, x.after_close]; };
    const lui = (ca: Row, tu: number, den: number) => pgq(`UPDATE kiot_ca SET opened_at = now() - $2 * interval '1 minute', closed_at = now() - $3 * interval '1 minute' WHERE id = $1`, [ca.ca_id, tu, den], true);
    const gui = async (phut: number): Promise<Row> => m.k.ok(m.send(await m.bill(dai.tn ?? (await daiCua('tn')), [{ item_id: X, qty: '1' }], { at: new Date(Date.now() - phut * MIN) })));
    const ca1 = await mo(); await chot(ca1); await lui(ca1, 600, 500);
    const ca2 = await mo(); await chot(ca2); await lui(ca2, 400, 300);
    const khong = { count: 0, total: '0', by_payment: [] }, tien = (n: number) => ({ count: n, total: String(n * 100_000), by_payment: [{ method: 'TM', amount: String(n * 100_000) }] });
    expect(await gui(550)).toMatchObject({ ca_id: ca1.ca_id });
    expect([await xem(ca1), await xem(ca2)]).toEqual([[1, khong], [0, khong]]);
    expect(await gui(450)).toMatchObject({ outcome: 'posted', ca_id: null }); // không bắt buộc mở ca: ghi như bán có mạng, nhưng vẫn báo
    await m.k.ok(m.k.goi('ql', 'PUT', '/kiot/ca/bat-buoc', { require_shift: true, reason: 'thử ca' }));
    const o = await gui(440);
    expect([m.reasons(o), o.review_status, (await dong(o, 'ql')).reasons.map((r: Row) => r.reason)]).toEqual([['SHIFT_MISSING'], 'pending', ['SHIFT_MISSING']]);
    expect([await xem(ca1), await xem(ca2)]).toEqual([[1, tien(2)], [0, khong]]);
    await gui(200);
    expect([await xem(ca1), await xem(ca2)]).toEqual([[1, tien(2)], [0, tien(1)]]);
    await m.k.ok(m.k.goi('ql', 'PUT', '/kiot/ca/bat-buoc', { require_shift: false, reason: 'thử xong' }));
    // danh sách ca đã chốt cho ra mã ca và đúng số của biên bản; kế toán không đứng quầy nào vẫn thấy, chi nhánh khác thì không
    const ds = async (who: string, q = ''): Promise<Row> => m.k.ok(m.k.goi(who, 'GET', `/kiot/ca/da-chot?quay=${m.Q}${q}`));
    const gon = (r: Row) => r.items.map((x: Row) => [x.ca_id, x.late_offline, x.after_close]);
    const mong = [[ca2.ca_id, { count: 0, total: '0' }, { count: 1, total: '100000' }], [ca1.ca_id, { count: 1, total: '100000' }, { count: 2, total: '200000' }]];
    for (const who of ['kt', 'ktcn', 'ql', 'tn']) expect([who, gon(await ds(who))]).toEqual([who, mong]);
    for (const who of ['ktxa', 'qlxa', 'ktb']) expect([who, (await ds(who)).items]).toEqual([who, []]);
    const dau = await ds('kt', '&late=true&limit=1');
    expect([gon(dau), gon(await ds('kt', `&late=true&limit=1&cursor=${dau.next_cursor}`))]).toEqual([[mong[0]], [mong[1]]]);
    const ca3 = await mo(); await chot(ca3);
    expect([gon(await ds('kt', '&limit=1'))[0][0], gon(await ds('kt', '&late=true')).length]).toEqual([ca3.ca_id, 2]);
  });

  it('người bán không tự duyệt đơn của mình, kể cả khi là cửa hàng trưởng và nhờ người khác gửi bù; cửa hàng trưởng khác duyệt được', async () => {
    for (const s of [await lech('ql'), await lech('ql', 'tn')]) {
      expect(await ma(s, 'ql')).toEqual([403, 'OFFLINE_SELF_APPROVE']);
      expect([await m.events(s.sale_id), (await dong(s, 'ql')).can_approve, (await dong(s, 'ql2')).can_approve]).toEqual([0, false, true]);
      expect(await m.k.ok(duyet(s, 'ql2'))).toMatchObject({ review_status: 'approved', decided_by_name: 'ql2', cashier_name: 'ql', total: '90000', can_approve: false });
      expect(await ma(s, 'ql')).toEqual([403, 'OFFLINE_SELF_APPROVE']); // đã duyệt rồi thì người bán cũng không bấm lại được
      expect(await m.events(s.sale_id)).toBe(1);
    }
  });

  it('cửa hàng trưởng gửi bù hộ thu ngân thì vẫn duyệt được, vì không phải người bán', async () => {
    const s = await lech('tn', 'ql');
    expect(await m.k.ok(duyet(s, 'ql'))).toMatchObject({ review_status: 'approved', cashier_name: 'tn', sent_by_name: 'ql' });
  });

  it('kế toán duyệt được trong chi nhánh mình, xem được danh sách, nhưng không bán và không trả hàng', async () => {
    for (const who of ['kt', 'ktcn']) {
      const s = await lech('tn');
      expect((await dong(s, who)).can_approve).toBe(true);
      expect(await m.k.ok(duyet(s, who))).toMatchObject({ review_status: 'approved', decided_by_name: who });
      expect(await m.events(s.sale_id)).toBe(1);
      expect((await m.k.goi(who, 'POST', '/kiot/ban-hang', { quay: m.Q, lines: [{ line_key: '1', item_id: X, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] })).statusCode).toBe(403);
      expect((await m.k.goi(who, 'POST', '/kiot/tra-hang', { quay: m.Q, sale_no: s.sale_no, refund_method: 'TM', reason: 'thử', lines: [{ line_key: '1', qty: '1' }] })).statusCode).toBe(403);
    }
  });

  it('thu ngân khác, người ngoài chi nhánh và cửa hàng khác không duyệt được', async () => {
    const s = await lech('tn');
    expect([(await dong(s, 'tn')).can_approve, (await dong(s, 'tn2')).can_approve]).toEqual([false, false]);
    for (const who of ['tn', 'tn2', 'qlxa', 'ktxa']) expect([who, (await duyet(s, who)).statusCode]).toEqual([who, 403]);
    for (const who of ['qlb', 'ktb']) expect([who, (await duyet(s, who)).statusCode]).toEqual([who, 404]);
    expect([await m.events(s.sale_id), (await dong(s, 'ql')).review_status]).toEqual([0, 'pending']);
  });
});
