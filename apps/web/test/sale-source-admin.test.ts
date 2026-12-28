// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — phiếu khai nguồn bán và lời gọi báo cáo voucher: chỉ đúng ô phải sửa, gửi đúng khuôn máy chủ.
import { describe, expect, it } from 'vitest';
import { shopSourcesApi, sourceBody, sourceForm, turned, type ShopSource } from '../src/model/settings/sale-sources';
import { voucherAdminApi } from '../src/model/voucher/admin';

const S: ShopSource = { code: 'ZALO', name: 'Zalo', kind: 'online', sort_order: 40, active: true, used: true };
const bad = (p: object) => { const r = sourceBody({ ...sourceForm(S), ...p }); return 'bad' in r ? r.bad : 'được'; };

describe('L2-NGUON-MAN nguồn bán', () => {
  it('mã viết thường thành chữ hoa; thứ tự để trống thì máy chủ tự xếp; mở ra lưu lại không đổi gì', () => {
    expect(sourceBody({ code: ' sieu_thi1 ', name: ' Siêu thị ', kind: 'offline', order: ' ' })).toEqual({ body: { code: 'SIEU_THI1', name: 'Siêu thị', kind: 'offline' } });
    expect(sourceBody(sourceForm(S))).toEqual({ body: { code: 'ZALO', name: 'Zalo', kind: 'online', sort_order: 40 } });
    expect(sourceForm(null)).toEqual({ code: '', name: '', kind: 'offline', order: '' });
  });
  it('chỉ đúng ô đầu tiên phải sửa', () => {
    expect([bad({ code: 'Siêu thị' }), bad({ code: 'A'.repeat(33) }), bad({ code: 'A'.repeat(32) }), bad({ name: ' ' }), bad({ order: '1,5' }), bad({ order: '100001' }), bad({ order: '100000' }), bad({ order: '0' })]).toEqual(['code', 'code', 'được', 'name', 'order', 'order', 'được', 'được']);
  });
  it('ngừng và dùng lại chỉ đổi trạng thái', () => {
    expect([turned(S), turned({ ...S, active: false }).active]).toEqual([{ code: 'ZALO', name: 'Zalo', kind: 'online', sort_order: 40, active: false }, true]);
  });
  it('thêm và sửa gọi đúng hành động, giữ khoá người gọi đưa; báo cáo voucher bỏ ngày trống', async () => {
    const seen: unknown[][] = [], call = (async (id: string, input: unknown, o: { key?: string }) => { seen.push([id, input, o.key]); return { items: [S] }; }) as never;
    const api = shopSourcesApi(call), b = { code: 'ZALO', name: 'Zalo', kind: 'online' as const };
    expect(await api.save(b, true, 'K1')).toEqual([S]);
    await api.save(b, false, 'K2');
    await voucherAdminApi(call).report('7', '', '2026-12-31');
    expect(seen).toEqual([['kiot.sale-source.create', b, 'K1'], ['kiot.sale-source.update', b, 'K2'], ['kiot.voucher.report', { campaign_id: '7', to: '2026-12-31' }, undefined]]);
  });
});
