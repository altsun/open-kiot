// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:15 PM Johnny Chu - Chu Hoàng Anh] P5-NK — mỗi việc OpenPOS ghi nhật ký (open-pos@104b3075:includes/class-tgs-pos-activity-hook.php:24-70) thì Kiot cũng có dòng nhật ký, qua đúng đường gọi thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findAction } from '@bizcity/platform/core/actions';
import { khung } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_640_000 + (Date.now() % 9000), P = '/kiot/chuyen-kho', D = '/kiot/de-nghi-chuyen';
let k: Awaited<ReturnType<typeof khung>>, X: string, Q: string, K1: string, K2: string;
const log = async (act: string): Promise<Row[]> => (await k.ok(k.goi('ql', 'GET', `/kiot/nhat-ky?quay=${Q}&act=${act}`))).log.rows;
const title = (id: string) => findAction(id)!.title;
const lines = (qty: string) => [{ line_key: 'a', item_id: X, qty }];

beforeAll(async () => {
  k = await khung('kiotnv', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  [Q, K1, K2] = [`A${k.RUN}`, `K1${k.RUN}`, `K2${k.RUN}`];
  await k.quay(A, Q, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '50');
});
afterAll(() => k?.dong());

describe('P5-NK từng việc có dòng nhật ký', () => {
  it('lưu khách: có dòng, không lộ tên và số điện thoại khách', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/nhat-ky', { quay: Q, device: 'pc', events: [{ type: 'app_open', ago: 0 }] }));
    await k.ok(k.goi('ql', 'POST', '/kiot/khach', { phone: '0900000321', name: 'Chị Mận' }));
    const [r] = await log('kiot.customer.create');
    expect(r).toMatchObject({ label: 'Thêm khách mới tại quầy (không cần đơn)', device: 'Máy tính' });
    expect(JSON.stringify(r)).not.toMatch(/0900000321|Mận/);
  });
  it('lập và sửa phiếu chuyển kho: về đúng chi nhánh của kho xuất, kèm số dòng hàng', async () => {
    const p = await k.ok(k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: lines('3'), mode: 'draft' }));
    await k.ok(k.goi('ql', 'POST', `${P}/sua`, { transfer_ref: p.transfer_ref, version: p.version, from_kho: K1, to_kho: K2, lines: lines('4') }));
    expect([(await log('kiot.transfer.create')).map((r) => r.detail), (await log('kiot.transfer.update')).map((r) => r.detail)]).toEqual([['1 dòng hàng'], ['1 dòng hàng']]);
  });
  it('lập và sửa đề nghị điều chuyển', async () => {
    const p = await k.ok(k.goi('ql', 'POST', D, { chi_nhanh: 'CN1', to_chi_nhanh: 'CN2', lines: lines('2') }));
    await k.ok(k.goi('ql', 'POST', `${D}/sua`, { request_ref: p.request_ref, version: p.version, to_chi_nhanh: 'CN2', lines: lines('5') }));
    expect([(await log('kiot.transfer-request.create')).length, (await log('kiot.transfer-request.update')).length]).toEqual([1, 1]);
  });
  it('đổi giao diện, đổi màu màn bán: có dòng nhật ký của đúng chi nhánh', async () => {
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/giao-dien', { branch: 'CN1', theme: 'noel' }));
    expect(await log('kiot.shop-theme.set')).toEqual([expect.objectContaining({ user: expect.any(String), label: 'Đổi giao diện máy bán' })]);
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/mau-chu-dao', { branch: 'CN1', color: '#7c3aed' }));
    expect(await log('kiot.shop-accent.set')).toEqual([expect.objectContaining({ user: expect.any(String), label: 'Đổi màu chủ đạo máy bán' })]);
  });
  it('việc do máy bán báo: in đơn, xem báo cáo, xuất báo cáo, tìm khách, mở lại đơn', async () => {
    const types = { order_print: 'In hóa đơn', report_view: 'Xem báo cáo', report_export: 'Xuất báo cáo', customer_search: 'Tìm kiếm khách hàng', order_reopen: 'Mở lại đơn cũ' };
    await k.ok(k.goi('ql', 'POST', '/kiot/nhat-ky', { quay: Q, device: 'mobile', events: Object.keys(types).map((type) => ({ type, ago: 1 })) }));
    for (const [type, label] of Object.entries(types)) expect(await log(type)).toEqual([expect.objectContaining({ label, device: 'Điện thoại' })]);
  });
  it('xem tổng quan và xuất định mức tồn: mỗi việc một loại riêng trong nhật ký', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/nhat-ky', { quay: Q, device: 'pc', events: [{ type: 'overview_view', ago: 2 }, { type: 'stock_max_export', ago: 1 }] }));
    expect([await log('overview_view'), await log('stock_max_export')]).toEqual([[expect.objectContaining({ label: 'Xem tổng quan', device: 'Máy tính' })], [expect.objectContaining({ label: 'Xuất định mức', device: 'Máy tính' })]]);
  });
  it('máy bị đưa về màn đăng nhập: nhật ký nói lý do và việc đang làm; mã lạ hiện nguyên mã, chữ không đúng dạng thì bỏ', async () => {
    const refs = ['AUTH_REFRESH_REUSED kiot.sale.list', 'NETWORK kiot.sale.confirm', 'MA_LA', '<b>chữ lạ</b>'];
    await k.ok(k.goi('ql', 'POST', '/kiot/nhat-ky', { quay: Q, device: 'pc', events: refs.map((ref, i) => ({ type: 'signed_out', ago: 10 + i, ref })) }));
    const rows = await log('signed_out');
    expect(rows[0]).toMatchObject({ label: 'Bị đưa về màn đăng nhập', device: 'Máy tính', user: expect.any(String) });
    expect(rows.map((r) => r.detail)).toEqual([`Phiên bị dùng ở hai nơi nên đã khoá · Lúc gọi: ${title('kiot.sale.list')} · Quầy ${Q}`, `Mất mạng khi làm mới phiên · Lúc gọi: ${title('kiot.sale.confirm')} · Quầy ${Q}`, `Mã MA_LA · Quầy ${Q}`, `Quầy ${Q}`]);
  });
});
