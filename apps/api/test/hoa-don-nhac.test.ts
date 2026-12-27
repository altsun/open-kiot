// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:19 PM Johnny Chu - Chu Hoàng Anh] P5-NHAC — nhắc chứng từ chưa có hoá đơn, qua đồng hồ và hàng đợi sự kiện thật của lõi trên PostgreSQL. Nhà cung cấp hoá đơn GIẢ LẬP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_720_000 + (Date.now() % 9000) * 2, B = A + 1, TN = `${A}01`, TN2 = `${A}02`, KHAC = `${B}01`;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, N: typeof import('../src/hoa-don/nhac.js'), HD: typeof import('../src/hoa-don/gui.js');
let run: (hour: number, o?: { date?: string; kind?: 'clock' | 'manual'; tenant?: number }) => Promise<string | null>;
const Q1 = 'NHA1', Q2 = 'NHA2';
let ao = '';
const ban = (quay: string, qty = '1') => k.ban(TN, quay, ao, [{ method: 'TM', amount: String(Number(qty) * 100000) }], qty) as Promise<Row>;
const xuat = (s: Row) => k.ok(k.goi(TN, 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: {} }));
const cu = () => pgq(`UPDATE kiot_sale SET created_at = created_at - interval '20 minutes' WHERE tenant_id = $1 AND created_at > now() - interval '15 minutes'`, [A], true).then(() => pgq(`UPDATE kiot_return SET created_at = created_at - interval '20 minutes' WHERE tenant_id = $1 AND created_at > now() - interval '15 minutes'`, [A], true));
const chuong = (ai = TN) => k.ok(k.goi(ai, 'GET', '/kiot/thong-bao')) as Promise<{ items: Row[]; unread: number }>;
const noi = (issuer: string) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer, reason: 'thử nhắc' }));

beforeAll(async () => {
  k = await khung('kiotnhac', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, [TN]: { tenant: A, role: 'kiot_thu_ngan' }, [TN2]: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:hoa-don-lap'] }, [KHAC]: { tenant: B, role: 'kiot_thu_ngan' } });
  for (const [id, t] of [[TN, A], [TN2, A], [KHAC, B]] as const) await pgq(`INSERT INTO users (id, tenant_id, email, full_name, password_hash, role) VALUES ($1, $2, $3, 'Thu ngân', 'x', 'kiot_thu_ngan')`, [id, t, `nhac${id}@vi-du.test`]);
  await k.quay(A, Q1, 'KNH', 'CN1'); await k.quay(A, Q2, 'KNH', 'CN2');
  ao = await k.hang('ql', `NH${k.RUN}`, 'KNH', '100');
  N = await import('../src/hoa-don/nhac.js'); HD = await import('../src/hoa-don/gui.js');
  const { db } = await import('@bizcity/platform/db/client'), { withRequestContext } = await import('@bizcity/platform/core/request-context');
  run = (hour, o = {}) => { const tenantId = String(o.tenant ?? A); return withRequestContext({ requestId: 'nhac', correlationId: 'nhac', tenantId }, () => db.transaction().execute((tx) => N.remindUnsent({ tx: tx as never, tenantId }, { date: o.date ?? day(0), hour, kind: o.kind ?? 'clock' }))); };
});
afterAll(() => k?.dong());

describe('P5-NHAC nhắc chứng từ chưa có hoá đơn', () => {
  it('câu báo: gom số lỗi và chưa gửi, từng chi nhánh, quá năm chi nhánh thì gộp; không có gì thì không báo', () => {
    expect(N.reminderText([], 9)).toBeNull();
    const rows = ['CN1', 'CN2', 'CN3', 'CN4', 'CN5', 'CN6', ''].map((branch, i) => ({ branch, failed: i === 0 ? 1 : 0, pending: 2 }));
    expect(N.reminderText(rows, 9)).toEqual({ title: 'Còn 15 chứng từ hôm nay chưa có hoá đơn (1 lỗi, 14 chưa gửi)', body: 'Lúc 9 giờ · CN1: 1 lỗi, 2 chưa gửi · CN2: 2 chưa gửi · CN3: 2 chưa gửi · CN4: 2 chưa gửi · CN5: 2 chưa gửi · và 2 chi nhánh khác' });
  });
  it('cửa hàng không tự xuất hoá đơn, đơn vừa lập trong 15 phút, ngoài 8 tới 22 giờ, lượt của ngày khác: không nhắc', async () => {
    await ban(Q1);
    expect(await run(9)).toBeNull(); // chưa bật
    await noi('kiot');
    expect(await run(9)).toBeNull(); // đơn vừa lập
    await cu();
    expect([await run(7), await run(23), await run(9, { date: day(-1) }), await run(9, { tenant: B })]).toEqual([null, null, null, null]);
    expect((await chuong()).items).toEqual([]);
  });
  it('đếm đơn chưa gửi, đơn lỗi và phiếu trả chờ điều chỉnh theo chi nhánh; đơn đã có số thì thôi; mỗi giờ một lần', async () => {
    const xong = await ban(Q1, '2'); await xuat(xong); await HD.issueDue(String(A));
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q1, sale_no: xong.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi ý', refund_method: 'TM' }));
    const loi = await ban(Q2); await xuat(loi);
    await pgq(`UPDATE kiot_einvoice e SET state = 'issue_error', next_step = 'none' FROM kiot_sale s WHERE s.id = e.sale_id AND s.doc_ref = $1`, [loi.sale_id], true);
    await cu();
    expect(await run(9)).not.toBeNull();
    expect(await run(9)).toBeNull();
    const c = await chuong();
    expect([c.unread, c.items[0]]).toMatchObject([1, { title: 'Còn 3 chứng từ hôm nay chưa có hoá đơn (1 lỗi, 2 chưa gửi)', body: 'Lúc 9 giờ · CN1: 2 chưa gửi · CN2: 1 lỗi', link: '/gui-thue', read: false }]);
    expect(await run(10)).not.toBeNull();
    expect((await chuong()).unread).toBe(2);
  });
  it('chỉ người gửi được hoá đơn của cửa hàng đó thấy; đọc rồi thì hết đếm ở người đó', async () => {
    expect([(await chuong(TN2)).items, (await chuong(KHAC)).items]).toEqual([[], []]);
    const ids = (await chuong()).items.map((x) => x.id);
    expect((await k.ok(k.goi(KHAC, 'POST', '/kiot/thong-bao/da-doc', { ids }))).marked).toBe(0);
    expect((await k.ok(k.goi(TN, 'POST', '/kiot/thong-bao/da-doc', { ids }))).marked).toBe(2);
    expect([(await chuong()).unread, (await k.ok(k.goi(TN, 'POST', '/kiot/thong-bao/da-doc', { ids }))).marked]).toEqual([0, 0]);
  });
  it('đồng hồ của lõi giao tới: 11 giờ có thêm một lần nhắc, cùng giờ gõ lại không thêm', async () => {
    const { tickClock, dispatchOnce } = await import('@bizcity/platform/core/events');
    const at = new Date(`${day(0)}T11:05:00+07:00`), tick = async () => { await tickClock(at, { tenantIds: [String(A)] }); for (let i = 0; i < 5; i++) if ((await dispatchOnce({ consumers: ['kiot.einvoice-reminder'], tenantId: String(A), limit: 50 })).done === 0) return; };
    await tick(); await tick();
    expect((await pgq(`SELECT dedupe_key FROM notifications WHERE tenant_id = $1 ORDER BY id`, [A])).map((r) => r.dedupe_key)).toEqual([9, 10, 11].map((h) => `${day(0)}T${String(h).padStart(2, '0')}`));
  });
});
