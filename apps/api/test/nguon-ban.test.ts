// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — nguồn bán và ghi chú đi cùng đơn từ lúc chốt tới danh sách, xem đơn; sửa ghi chú sau khi bán. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 990000 + (Date.now() % 9000), B = A + 10000, C = A + 20000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '';
type Row = Record<string, any>;
const ban = (them: object = {}, ten = 'tn') => k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }], ...them });
const nguon = (ten = 'ql'): Promise<Row[]> => k.ok(k.goi(ten, 'GET', '/kiot/nguon-ban')).then((r) => r.items);
const loi = async (r: ReturnType<typeof ban>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const ghiChu = (id: string, note: string, ten = 'tn') => k.goi(ten, 'PUT', `/kiot/ban-hang/${id}/ghi-chu`, { note });

beforeAll(async () => {
  k = await khung('kiotnb', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] },
    khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, moi: { tenant: C, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `NB${k.RUN}`;
  await k.quay(A, Q, `KB${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KB${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-NB nguồn bán', () => {
  it('đơn không chọn nguồn là Gần shop; chọn theo mã hoặc tên thì đơn chụp mã và tên; danh sách lọc theo nguồn', async () => {
    const a = await k.ok(ban()), z = await k.ok(ban({ source: 'zalo' })), s = await k.ok(ban({ source: 'TMĐT-Shopee' }));
    expect([a, z, s].map((x) => [x.source_code, x.source_name])).toEqual([['GAN_SHOP', 'Gần shop'], ['ZALO', 'Zalo'], ['TMDT_SHOPEE', 'TMĐT-Shopee']]);
    const loc = async (q: string) => (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}${q}`))).items.map((x: Row) => [x.sale_id, x.source_name]);
    expect(await loc('&source=ZALO')).toEqual([[z.sale_id, 'Zalo']]);
    expect(await loc('')).toEqual([[s.sale_id, 'TMĐT-Shopee'], [z.sale_id, 'Zalo'], [a.sale_id, 'Gần shop']]);
  });

  it('nguồn lạ thì từ chối, không ghi đơn; ngừng dùng thì đơn mới không chọn được nhưng đơn cũ giữ tên lúc bán', async () => {
    const cu = await k.ok(ban({ source: 'HOTLINE' }));
    expect(await loi(ban({ source: 'TIKTOK_SHOP' }))).toEqual([400, 'SALE_SOURCE']);
    await k.ok(k.goi('ql', 'PUT', '/kiot/nguon-ban/HOTLINE', { name: 'Tổng đài', kind: 'online', active: false }));
    const n = Number((await pgq('SELECT count(*) AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n);
    expect(await loi(ban({ source: 'HOTLINE' }))).toEqual([400, 'SALE_SOURCE']);
    expect(Number((await pgq('SELECT count(*) AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n)).toBe(n);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${cu.sale_id}`))).source_name).toBe('Hotline');
    expect((await nguon()).find((x) => x.code === 'HOTLINE')).toEqual({ code: 'HOTLINE', name: 'Tổng đài', kind: 'online', sort_order: 30, active: false, used: true });
    const lai = await k.ok(k.goi('ql', 'PUT', '/kiot/nguon-ban/HOTLINE', { name: 'Tổng đài', kind: 'offline' }));
    expect(lai.items.find((x: Row) => x.code === 'HOTLINE')).toMatchObject({ kind: 'offline', active: false, sort_order: 30 }); // sửa tên không tự bật lại
    await k.ok(k.goi('ql', 'PUT', '/kiot/nguon-ban/HOTLINE', { name: 'Tổng đài', kind: 'offline', active: true }));
    expect((await k.ok(ban({ source: 'HOTLINE' }))).source_name).toBe('Tổng đài');
  });

  it('thêm nguồn: xếp cuối; trùng mã, trùng tên không kể hoa thường, mã sai khuôn, sửa mã chưa có thì từ chối; thu ngân không sửa được', async () => {
    const them = (o: object, ten = 'ql') => k.goi(ten, 'POST', '/kiot/nguon-ban', { code: 'TIKTOK_LIVE', name: 'Tiktok live', kind: 'online', ...o });
    expect((await them({}, 'tn')).statusCode).toBe(403);
    expect((await k.ok(them({}))).items.at(-1)).toEqual({ code: 'TIKTOK_LIVE', name: 'Tiktok live', kind: 'online', sort_order: 150, active: true, used: false });
    expect(await nguon()).toHaveLength(15);
    expect(await loi(them({ name: 'Khác tên' }))).toEqual([409, 'SALE_SOURCE_EXISTS']);
    expect(await loi(them({ code: 'Z2', name: ' ZALO ' }))).toEqual([409, 'SALE_SOURCE_EXISTS']);
    expect((await them({ code: 'có dấu', name: 'X' })).statusCode).toBe(400);
    expect((await k.goi('ql', 'PUT', '/kiot/nguon-ban/CHUA_CO', { name: 'Y', kind: 'online' })).statusCode).toBe(404);
    expect(await loi(k.goi('ql', 'PUT', '/kiot/nguon-ban/ZALO', { name: 'Website', kind: 'online' }))).toEqual([409, 'SALE_SOURCE_EXISTS']);
    expect((await nguon('khac')).map((x) => x.code)).not.toContain('TIKTOK_LIVE');
  });

  it('cửa hàng chưa khai: xem không ghi gì; hai người cùng sửa lần đầu vẫn đủ 14 nguồn', async () => {
    expect(await nguon('moi')).toHaveLength(14);
    expect(await pgq('SELECT 1 FROM kiot_nguon_ban WHERE tenant_id = $1', [C])).toEqual([]);
    await Promise.all(['ZALO', 'KHAC', 'WEBSITE'].map((c) => k.ok(k.goi('moi', 'PUT', `/kiot/nguon-ban/${c}`, { name: `${c} mới`, kind: 'online', sort_order: 1 }))));
    const xs = await nguon('moi');
    expect([xs.length, xs.slice(0, 3).map((x) => x.name)]).toEqual([14, ['KHAC mới', 'WEBSITE mới', 'ZALO mới']]);
  });
});

describe('L2-NB ghi chú', () => {
  it('ghi chú đi cùng đơn, bỏ khoảng trắng hai đầu; quá 1000 ký tự thì từ chối; đơn đổi hàng cũng nhận', async () => {
    const s = await k.ok(ban({ note: '  Giao sau 17h\ngọi trước  ' }));
    expect(s.note).toBe('Giao sau 17h\ngọi trước');
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}&limit=1`))).items[0]).toMatchObject({ sale_id: s.sale_id, note: s.note });
    expect((await ban({ note: 'x'.repeat(1001) })).statusCode).toBe(400);
    const d = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, reason: 'Đổi màu', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [], note: 'đổi màu xanh', source: 'WEBSITE' } }));
    expect([d.sale.note, d.sale.source_code]).toEqual(['đổi màu xanh', 'WEBSITE']);
  });

  it('sửa sau khi bán: đơn ra ghi chú mới, có vết ai sửa từ gì sang gì; gửi lại y như cũ thì không ghi; tiền và bản chứng từ không đổi', async () => {
    const s = await k.ok(ban({ note: 'A' })), xem = () => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`));
    const truoc = await xem(), suKien = () => pgq("SELECT count(*)::int AS n FROM event_outbox WHERE tenant_id = $1", [A]);
    const e0 = await suKien();
    expect(await k.ok(ghiChu(s.sale_id, ' B '))).toEqual({ sale_id: s.sale_id, note: 'B', changed: true });
    expect(await k.ok(ghiChu(s.sale_id, 'B'))).toEqual({ sale_id: s.sale_id, note: 'B', changed: false });
    expect(await xem()).toEqual({ ...truoc, note: 'B' });
    expect(await suKien()).toEqual(e0);
    expect((await k.ok(ghiChu(s.sale_id, ''))).changed).toBe(true); // xoá ghi chú
    expect(await pgq('SELECT note_before, note_after, created_by FROM kiot_sale_ghi_chu WHERE tenant_id = $1 AND sale_id = (SELECT id FROM kiot_sale WHERE doc_ref = $2) ORDER BY id', [A, s.sale_id]))
      .toEqual([{ note_before: 'A', note_after: 'B', created_by: 'user:tn' }, { note_before: 'B', note_after: '', created_by: 'user:tn' }]);
  });

  it('không sửa được đơn của chi nhánh khác, cửa hàng khác', async () => {
    const s = await k.ok(ban({ note: 'giữ' }));
    expect((await ghiChu(s.sale_id, 'x', 'tn2')).statusCode).toBe(403);
    expect((await ghiChu(s.sale_id, 'x', 'khac')).statusCode).toBe(404);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`))).note).toBe('giữ');
  });
});
