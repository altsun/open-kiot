// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:34 PM Johnny Chu - Chu Hoàng Anh] P5-TC — đầu và cuối phiếu lấy từ thông tin cửa hàng: ô riêng của chi nhánh thắng, ô trống không in, chữ được thoát ký tự.
import { describe, expect, it } from 'vitest';
import { shopInfo } from '../src/controller/print/shop-info';
import { renderBill } from '../src/model/print/bill-html';
import type { BillModel } from '../src/model/print/bill';
import { billShop, shopProblem, type ShopForm, type ShopInfo } from '../src/model/print/shop';

const O: ShopForm = { name: '', phone: '', address: '', hours: '', website: '', logo: '' };
const info = (shop: Partial<ShopForm>, own: Partial<ShopForm> = {}): ShopInfo => ({ shop: { ...O, ...shop }, branches: [{ branch: 'CN1', ...O, ...own }, { branch: 'CN2', ...O }], counters: [{ code: 'Q1', branch: 'CN1' }, { code: 'Q2', branch: 'CN2' }] });

describe('P5-TC thông tin cửa hàng trên phiếu', () => {
  it('tên và địa chỉ theo chi nhánh của quầy; ô chi nhánh bỏ trống thì theo cả cửa hàng', () => {
    const d = info({ name: 'Sữa Mẫu', phone: '19001234', address: '1 phố Mẫu', website: 'mau.vn' }, { name: 'Sữa Mẫu Cầu Giấy', address: '2 phố Mẫu' });
    expect(billShop(d, 'Q1', 'Đăng ký')).toEqual({ store: 'Sữa Mẫu Cầu Giấy', shop: { lines: ['19001234  |  mau.vn', '2 phố Mẫu'], foot: ['Hotline: 19001234', 'Đặt hàng trực tuyến: mau.vn'] } });
    expect(billShop(d, 'Q2', 'Đăng ký')).toMatchObject({ store: 'Sữa Mẫu', shop: { lines: ['19001234  |  mau.vn', '1 phố Mẫu'] } });
    expect(billShop(d, 'LA', 'Đăng ký').store).toBe('Sữa Mẫu');
  });
  it('tên trống thì là tên đã đăng ký; ô trống không in và không có số mẫu', () => {
    expect(billShop(info({}), 'Q1', 'Đăng ký')).toEqual({ store: 'Đăng ký', shop: { lines: [], foot: [] } });
    expect(billShop(info({ hours: '7h - 21h30' }), 'Q1', 'Đăng ký').shop).toEqual({ lines: ['Giờ mở cửa: 7h - 21h30'], foot: [] });
    expect(billShop(null, 'Q1', 'Đăng ký')).toEqual({ store: 'Đăng ký' });
  });
  it('phiếu có logo khi đã khai; chữ do người dùng nhập được thoát ký tự', () => {
    const m = (d: ShopInfo): BillModel => ({ ...billShop(d, 'Q1', 'A'), title: 'T', meta: [], items: [], summary: [], payment: [], footer: [] });
    const html = renderBill(m(info({ name: '<b>A</b>', address: '"1" & 2', logo: 'https://anh.mau/logo.png' })));
    expect(html).toContain('src="https://anh.mau/logo.png"');
    expect(html).toContain('&lt;b&gt;A&lt;/b&gt;');
    expect(html).toContain('&quot;1&quot; &amp; 2');
    expect(renderBill(m(info({})))).not.toContain('<img');
  });
  it('logo chỉ nhận địa chỉ https', () => {
    expect(['', 'https://a.vn/l.png', 'http://a.vn/l.png', 'javascript:alert(1)', 'https://a.vn/"x'].map((logo) => shopProblem({ ...O, logo }))).toEqual([null, null, 'logo', 'logo', 'logo']);
  });
  it('đổi cửa hàng khi lượt đọc trước chưa xong: bản đến muộn của cửa hàng cũ không đè lên, cũng không đè bản vừa lưu', async () => {
    const waiting: ((v: ShopInfo) => void)[] = [], call = (() => new Promise((r) => { waiting.push(r as never); })) as never, late = async (i: number, name: string) => { waiting[i]!(info({ name })); await new Promise((r) => setTimeout(r)); return shopInfo.now()?.shop.name; };
    shopInfo.load(call); shopInfo.load(call);
    expect(await late(0, 'Cửa hàng cũ')).toBeUndefined();
    expect(await late(1, 'Cửa hàng mới')).toBe('Cửa hàng mới');
    shopInfo.load(call); shopInfo.load(call);
    expect([await late(3, 'Mới trước'), await late(2, 'Cũ sau')]).toEqual(['Mới trước', 'Mới trước']);
    shopInfo.load(call); shopInfo.set(info({ name: 'Vừa lưu' }));
    expect(await late(4, 'Đọc dở')).toBe('Vừa lưu');
  });
});
