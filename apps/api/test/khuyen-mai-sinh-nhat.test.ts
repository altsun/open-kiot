// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — chương trình theo ngày sinh của khách và theo loại đơn, qua API thật trên PostgreSQL thử (POS-RULE-064, 065).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_070_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '';
type Row = Record<string, any>;
const ct = (options: object): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: 'SN', name: 'Sinh nhật', kind: 'percent', active: true, rules: [{ type: 'percent', item_id: AO, pct: '10' }], options }));
const lines = () => [{ line_key: '1', item_id: AO, qty: '1' }];
const tong = async (khach: object = {}) => (await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: lines(), promo: {}, ...khach }))).totals.total;
let so = 0;
const khach = async (birthday: string): Promise<{ partner_code: string }> => ({ partner_code: (await k.ok(k.goi('tn', 'POST', '/kiot/khach', { phone: `09550000${String(so++).padStart(2, '0')}`, name: 'Khách', birthday }))).customer.code });
const NAY = day(0), [, THANG, NGAY] = NAY.split('-') as [string, string, string];

beforeAll(async () => {
  k = await khung('kiotsn', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `SN${k.RUN}`;
  await k.quay(A, Q, `KN${k.RUN}`);
  AO = await k.hang('ql', `AO${k.RUN}`, `KN${k.RUN}`, '1000');
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L2-KSN khuyến mại theo khách và loại đơn', () => {
  it('đúng ngày sinh: chỉ khách có ngày sinh trùng ngày tháng hôm nay; khách lẻ và khách chưa khai ngày sinh thì không; chốt đơn máy chủ kiểm lại', async () => {
    await ct({ birthday: 'day' });
    const dung = await khach(`1988-${THANG}-${NGAY}`), sai = await khach(`1988-${day(-1).slice(5)}`), khong = await khach('');
    expect([await tong(dung), await tong(sai), await tong(khong), await tong()]).toEqual(['90000', '100000', '100000', '100000']);
    const g = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: lines(), promo: {}, ...dung }));
    const chot = (ai: object, tien: string) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: lines(), ...ai, payments: [{ method: 'TM', amount: tien }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } });
    expect((await chot(sai, '90000')).statusCode).toBe(409);
    expect((await k.ok(chot(dung, '90000'))).totals.total).toBe('90000');
  });

  it('theo tháng: mọi ngày sinh trong tháng này; theo tuần: hôm nay có, cách 20 ngày thì không', async () => {
    const homNay = await khach(`1988-${THANG}-${NGAY}`), cungThang = await khach(`1970-${THANG}-${NGAY === '01' ? '28' : '01'}`), xa = await khach(`1970-${day(-40).slice(5, 7)}-15`), haiMuoi = await khach(`1988-${day(-20).slice(5)}`);
    await ct({ birthday: 'month' });
    expect([await tong(homNay), await tong(cungThang), await tong(xa)]).toEqual(['90000', '90000', '100000']);
    await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1', [A]);
    await ct({ birthday: 'week' });
    expect([await tong(homNay), await tong(haiMuoi)]).toEqual(['90000', '100000']);
  });

  it('loại đơn: chương trình chỉ cho bán sỉ hoặc đơn đặt không áp tại quầy; có bán lẻ thì áp; kèm đơn tối thiểu thì phải đủ cả hai', async () => {
    for (const [order_types, min, want] of [[['wholesale', 'so'], undefined, '100000'], [['retail', 'so'], undefined, '90000'], [['retail'], '100001', '100000'], [['retail'], '100000', '90000']] as const) {
      await ct({ order_types, ...(min ? { min_order_total: min } : {}) });
      expect(await tong()).toBe(want);
      await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1', [A]);
    }
  });
});
