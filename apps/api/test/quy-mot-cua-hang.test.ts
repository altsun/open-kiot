// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — chứng minh hai chỗ Kiot hiện thực khác open-pos vẫn cho cùng kết quả khi cửa hàng chỉ có một chi nhánh:
//   (1) sổ theo chi nhánh của quầy ⇔ sổ theo site: mọi quầy vào chung một sổ, không phải chọn chi nhánh;
//   (2) ngày tiền bán / hoàn = DATE(created_at) của phiếu theo giờ Việt Nam (cash-fund-service.php:591 ledger_cash_daily), không theo ngày kinh doanh của đơn.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const S = 930000 + (Date.now() % 9000) * 2, S2 = S + 1; // S: quầy không khai chi nhánh; S2: mọi quầy cùng CN1
let k: Awaited<ReturnType<typeof khung>>;

beforeAll(async () => {
  k = await khung('kiotqs', { q0: { tenant: S, role: 'kiot_quan_ly' }, q1: { tenant: S2, role: 'kiot_quan_ly' } });
});
afterAll(() => k?.dong());

describe.each([['q0', S, ''], ['q1', S2, 'CN1']] as const)('L4-QUY một cửa hàng (%s) cùng kết quả open-pos', (ten, tenant, cn) => {
  it('hai quầy vào chung một sổ, không cần chọn chi nhánh; phiếu thu 23:30 và 00:30 giờ Việt Nam thuộc hai ngày, dù đơn cùng ngày kinh doanh', async () => {
    const KHO = `S${k.RUN}`, Q = [`SA${k.RUN}`, `SB${k.RUN}`] as const;
    for (const q of Q) await k.quay(tenant, q, KHO, cn);
    const item = await k.hang(ten, `NUOC${k.RUN}`, KHO, '20');
    const tm = [{ method: 'TM', amount: '100000' }];
    const khuya = (await k.ban(ten, Q[0], item, tm)).sale_no; // 23:30 hai hôm trước (giờ Việt Nam) = 16:30 UTC cùng ngày
    const som = (await k.ban(ten, Q[1], item, tm)).sale_no; // 00:30 hôm qua (giờ Việt Nam) = 17:30 UTC ngày trước
    const nay = (await k.ban(ten, Q[1], item, [{ method: 'TM', amount: '30000' }, { method: 'QR', amount: '70000' }])).sale_no;
    await k.ok(k.goi(ten, 'POST', '/kiot/tra-hang', { quay: Q[0], sale_no: nay, refund_method: 'TM', reason: 'lỗi', lines: [{ line_key: '1', qty: '1' }] }));
    for (const [no, luc] of [[khuya, `${day(-2)} 23:30`], [som, `${day(-1)} 00:30`]]) {
      await pgq(`UPDATE kiot_sale_payment SET created_at = $3::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' WHERE sale_id = (SELECT id FROM kiot_sale WHERE tenant_id = $1 AND sale_no = $2)`, [tenant, no, luc], true);
    }
    await k.ok(k.goi(ten, 'POST', '/kiot/quy/khoan', { entry_type: 'opening_cash', amount: '500000', entry_date: day(-3) }));
    await k.ok(k.goi(ten, 'PUT', '/kiot/quy/cai-dat', { open_date: day(-2) }));
    // open-pos: 500.000 tồn két ghi tay; phiếu thu 100.000 hai hôm trước, 100.000 hôm qua, 30.000 hôm nay; phiếu chi hoàn 100.000 hôm nay
    const d = await k.ok(k.goi(ten, 'GET', '/kiot/quy'));
    expect(d.chi_nhanh).toBe(cn);
    expect(d.balance).toBe('630000');
    expect(d.rows.map((r: Record<string, string>) => [r.date, r.opening, r.cash_sale, r.manual_in, r.cash_refund, r.closing])).toEqual([
      [day(0), '700000', '30000', '0', '100000', '630000'],
      [day(-1), '600000', '100000', '0', '0', '700000'],
      [day(-2), '500000', '100000', '0', '0', '600000'],
      [day(-3), '0', '0', '500000', '0', '500000'],
    ]);
  });
});
