// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:56 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU — bán tiếp: chọn hồ sơ khách theo SĐT, không có hoặc không tra được thì dùng tên và SĐT trên đơn.
import { describe, expect, it } from 'vitest';
import type { Customer } from '../src/model/customers/api';
import { nextBuyer } from '../src/model/sale/sell-next';

const don = { name: 'Cô Hiền', phone: '0944000444', saved: true as const };
const ho = (them: Partial<Customer>): Customer => ({ code: '0944000444', name: 'Cô Hiền', phone: '0944000444', address: '', tax_code: '', email: '', in_catalog: true, order_count: 1, total_spent: '0', credit_sold: '0', last_order_at: null, ...them });

describe('L1-DOI-CHIEU bán tiếp', () => {
  it('lấy đúng hồ sơ của SĐT, không lấy người chỉ khớp gần đúng', async () => {
    const r = await nextBuyer(don, async () => [ho({ code: 'KH9', phone: '0944000445', name: 'Người khác' }), ho({ name: 'Cô Hiền mới', tax_code: '0101234567' })]);
    expect(r).toMatchObject({ how: 'found', who: { name: 'Cô Hiền mới', taxCode: '0101234567' } });
  });
  it('chưa có hồ sơ và không tra được: đều dùng tạm khách trên đơn, nhưng báo khác nhau', async () => {
    expect(await nextBuyer(don, async () => [ho({ code: 'KH9', phone: '0944000445' })])).toEqual({ how: 'new', who: don });
    expect(await nextBuyer(don, () => Promise.reject(new Error('mất mạng')))).toEqual({ how: 'unsure', who: don });
  });
});
