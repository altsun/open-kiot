// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:31 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — quản lý chương trình khuyến mại và phạm vi áp dụng (chi nhánh, lịch, thời gian). API thật trên PostgreSQL thử.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js'; // khung TRƯỚC mã nguồn: khung đặt DATABASE_URL, lõi chụp cấu hình lúc nạp
import { shopNow } from '../src/ban-hang/khuyen-mai.js';

const A = 970000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q2 = '', AO = '', BUT = '';
type Row = Record<string, any>;
const NEN = { active: true, allow_stack: false };
const luu = (body: object, ten = 'ql') => k.goi(ten, 'POST', '/kiot/khuyen-mai', { ...NEN, ...body });
const ct = async (code: string, kind: string, rules: object[], them: object = {}): Promise<Row> => k.ok(luu({ code, name: `CT ${code}`, kind, rules, ...them }));
const tat = (id: string) => k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${id}/luu-tru`, {}));
const dong = (item: string, qty = '1', key = '1', them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const gia = (lines: object[], promo: object | null = {}, them: object = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, ...(promo ? { promo } : {}), ...them }));

beforeAll(async () => {
  k = await khung('kiotkmql', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `KP${k.RUN}`; Q2 = `KR${k.RUN}`;
  const KHO = `KL${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  await k.quay(A, Q2, KHO, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, KHO, '1000');
  BUT = await k.hang('ql', `BUT${k.RUN}`, KHO, '1000');
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L2-KM2 phạm vi áp dụng', () => {
  it('chi nhánh, lịch và thời gian: ngoài phạm vi thì không áp', async () => {
    const r = [{ type: 'percent', item_id: AO, pct: '10' }], sau = new Date(Date.now() + 86_400_000).toISOString(), truoc = new Date(Date.now() - 86_400_000).toISOString();
    const thu = new Date().getUTCDay(), homNay = ((thu + (new Date().getUTCHours() >= 17 ? 1 : 0)) % 7) || 7;
    for (const [them, ap] of [[{ branches: ['CN2'] }, false], [{ branches: ['CN1', 'CN2'] }, true], [{ start_at: sau }, false], [{ end_at: truoc }, false], [{ start_at: truoc, end_at: sau }, true], [{ active: false }, false],
      [{ options: { weekdays: [homNay] } }, true], [{ options: { weekdays: [(homNay % 7) + 1] } }, false], [{ auto_apply: false }, false], [{ options: { scope_items: [BUT] } }, false]] as [object, boolean][]) {
      const p = await ct('PHAMVI', 'percent', r, them);
      expect([JSON.stringify(them), (await gia([dong(AO)])).totals.total]).toEqual([JSON.stringify(them), ap ? '90000' : '100000']);
      await tat(p.id);
    }
    await ct('CHICN2', 'percent', r, { branches: ['CN2'] });
    expect((await gia([dong(AO)], {}, { quay: Q2 })).totals.total).toBe('90000'); // theo chi nhánh của quầy
    expect(shopNow(new Date('2026-12-27T17:30:00Z'))).toMatchObject({ date: '2026-12-28', weekday: 1, time: '00:30' }); // giờ Việt Nam
    expect(shopNow(new Date('2026-12-27T16:59:00Z'))).toMatchObject({ date: '2026-12-27', weekday: 7, time: '23:59' });
  });
  // L1-BANG-KM
  it('báo giá kèm giá trước và sau giảm, tồn quà, và lý do các chương trình không áp', async () => {
    const p = await ct('AO10', 'percent', [{ type: 'percent', item_id: AO, pct: '10' }]), x = await ct('TO', 'percent', [{ type: 'percent', item_id: AO, pct: '20' }], { options: { min_order_total: '1000000' } });
    await ct('CN2', 'percent', [{ type: 'percent', item_id: AO, pct: '20' }], { branches: ['CN2'] });
    const q = await ct('TQ', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: AO, qty: '1' }], gifts: [{ item_id: BUT, qty: 1 }] }]);
    const { promo } = await gia([dong(AO, '2')]);
    expect(promo.rows.map((r: Row) => [r.program_id, r.list_price, r.promo_price, r.gift_stock])).toEqual([[p.id, '100000', '90000', null], [q.id, null, null, '1000']]);
    expect(promo.skipped).toEqual([{ program_id: x.id, code: 'TO', name: 'CT TO', reason: 'tổng đơn chưa đủ 1.000.000' }]);
  });
});

describe('L2-KM2 quản lý chương trình', () => {
  const PC = () => ({ code: 'QL1', name: 'Quản lý', kind: 'percent', rules: [{ type: 'percent', item_id: AO, pct: '10' }] });
  it('chỉ người sửa giá được lưu; cửa hàng khác không thấy; sửa chồng nhau thì người sau phải tải lại', async () => {
    expect((await luu(PC(), 'tn')).statusCode).toBe(403);
    const p = await k.ok(luu({ ...PC(), start_at: '2026-01-01T00:00:00+07:00', options: { weekdays: [1], time_start: '22:00', time_end: '06:00' } }));
    expect(p).toMatchObject({ version: 1, start_at: '2025-12-31T17:00:00.000Z', options: { weekdays: [1], time_start: '22:00', time_end: '06:00' }, used_total: 0, archived: false, updated_by: 'user:ql' });
    expect((await k.ok(k.goi('khac', 'GET', '/kiot/khuyen-mai'))).items).toEqual([]);
    expect((await luu({ ...PC(), id: p.id, version: 1 }, 'khac')).statusCode).toBeGreaterThanOrEqual(400);
    expect((await k.ok(luu({ ...PC(), id: p.id, version: 1, name: 'Lần 2' }))).version).toBe(2);
    expect((await luu({ ...PC(), id: p.id, version: 1 })).json().error.details).toMatchObject({ code: 'VERSION_CONFLICT', version: 2 });
    expect((await luu(PC())).json().error.details.code).toBe('CODE_TAKEN');
    expect((await tat(p.id)).archived).toBe(true);
    expect((await luu({ ...PC(), id: p.id, version: 3 })).json().error.details.code).toBe('ARCHIVED');
    const moi = await k.ok(luu(PC())); // mã của chương trình đã lưu trữ dùng lại được
    expect((await k.ok(k.goi('tn', 'GET', '/kiot/khuyen-mai?q=ql1&status=active'))).items.map((x: Row) => x.id)).toEqual([moi.id]);
    await tat(moi.id);
  });

  it('khai sai thì không lưu: luật lệch loại, hai kiểu giảm, quá 100%, mặt hàng lạ, ngày ngược, giờ thiếu đầu cuối', async () => {
    const sai = async (o: object) => (await luu({ ...PC(), code: 'SAI', ...o })).statusCode;
    const r = PC().rules[0]!;
    for (const o of [{ kind: 'fixed_price' }, { rules: [{ ...r, amount: '5000' }] }, { rules: [{ type: 'percent', item_id: AO }] }, { rules: [{ ...r, pct: '101' }] }, { rules: [{ ...r, pct: '0' }] }, { rules: [{ ...r, item_id: '01J00000000000000000000000' }] },
      { start_at: '2026-02-01T00:00:00Z', end_at: '2026-01-01T00:00:00Z' }, { options: { time_start: '08:00' } }, { rules: [] }]) expect([JSON.stringify(o), await sai(o)]).toEqual([JSON.stringify(o), 400]);
    expect(await pgq("SELECT 1 FROM kiot_khuyen_mai WHERE tenant_id = $1 AND code = 'SAI'", [A])).toEqual([]);
  });
});
