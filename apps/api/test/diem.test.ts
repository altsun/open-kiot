// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — điểm thành viên qua API thật trên PostgreSQL thử: khai chương trình, điểm báo trước, tích khi bán / khi tiền QR về, hoàn khi trả và đổi hàng, hết hạn.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_150_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '', QUA = '';
type Row = Record<string, any>;
const BA = '0977000001', NAM = '0977000002', TU = '0977000003', SAU = '0977000004';
const CT = (o: Row = {}): Row => ({ code: 'TIEN', title: 'Tích theo tiền', kind: 'amount', active: true, ...o });
const luu = (content: Row, base_version: number, ten = 'ql') => k.goi(ten, 'POST', '/kiot/diem/chuong-trinh', { ...content, base_version });
const ct = (ten = 'ql'): Promise<Row> => k.ok(k.goi(ten, 'GET', '/kiot/diem/chuong-trinh'));
const than = (qty: string, phone?: string, them: Row = {}): Row => ({ quay: Q, lines: [{ line_key: '1', item_id: AO, qty }], ...(phone ? { partner_phone: phone, partner_name: `Khách ${phone}` } : {}), ...them });
const ban = (qty: string, phone?: string, them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { payments: [{ method: 'TM', amount: `${Number(qty) * 100000}` }], ...than(qty, phone, them) }));
const gia = async (qty: string, phone?: string, them: Row = {}): Promise<Row> => (await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: than(qty).lines, ...(phone ? { partner_phone: phone } : {}), ...them }))).points;
const diem = (code: string, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/khach/${code}/diem`));
const tra = (s: Row, qty: string): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'khách đổi ý', refund_method: 'TM', lines: [{ line_key: '1', qty }] }));
const lichSu = async (code: string) => (await diem(code)).history.map((h: Row) => [h.kind, h.points, h.sale_no ?? '', h.return_no ?? '']);

beforeAll(async () => {
  k = await khung('kiotdiem', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `DI${k.RUN}`;
  await k.quay(A, Q, `KD${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KD${k.RUN}`, '1000');
  QUA = await k.hang('ql', `QU${k.RUN}`, `KD${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-DIEM điểm thành viên', () => {
  it('chưa khai chương trình: không báo điểm, không tích; khách xem được là chưa bật', async () => {
    expect(await gia('1', BA)).toBeNull();
    expect((await ban('1', BA)).points_earned).toBe('0');
    expect(await diem(BA)).toMatchObject({ enabled: false, balance: '0', tier: { name: 'Thành viên' }, next_tier: null, history: [] });
  });

  it('lưu chương trình: báo mọi lỗi một lần, thu ngân không lưu được, hai người sửa cùng bản thì người sau tải lại, chương trình đã lưu không bỏ được', async () => {
    const sai = await luu({ policies: [CT({ earn_unit: '0' }), CT({ code: 'tien', kind: 'item', items: [] })], tiers: [{ key: 'a', name: 'A', min_points: 0, multiplier: '0' }, { key: 'a', name: 'B', min_points: 1 }] }, 0);
    expect(sai.statusCode).toBe(400);
    for (const c of ['TIER_DUPLICATE', 'CODE_DUPLICATE', 'tiers.0.multiplier', 'policies.0.earn_unit', 'policies.1.items']) expect(sai.body).toContain(c);
    const la = await luu({ policies: [CT({ kind: 'item', items: [{ item_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', points: '1' }] })] }, 0);
    expect([la.statusCode, la.body]).toEqual([400, expect.stringContaining('ITEM_UNKNOWN')]);
    expect((await luu({ policies: [CT()] }, 0, 'tn')).statusCode).toBe(403);
    const v1 = await k.ok(luu({ settings: { earn: true, tier_multiplier: true }, tiers: [{ key: 'vang', name: 'Vàng', min_points: 500, multiplier: '1.25' }, { key: 'moi', name: 'Mới', min_points: 0 }], policies: [CT({ keep_days: 365 })] }, 0));
    expect(v1).toMatchObject({ version: 1, updated_by: 'ql', content: { settings: { earn: true, label: 'điểm' }, policies: [{ code: 'TIEN', earn_rate: '1', earn_unit: '1000', keep_days: 365 }] } });
    expect((await luu({ policies: [CT()] }, 9)).body).toContain('VERSION_CONFLICT');
    const cu = await luu({ policies: [CT()] }, 0), bo = await luu({ ...v1.content, policies: [] }, 1);
    expect([cu.statusCode, cu.body]).toEqual([409, expect.stringContaining('VERSION_CONFLICT')]);
    expect([bo.statusCode, bo.body]).toEqual([400, expect.stringContaining('POLICY_REMOVED')]);
    expect([(await ct('tn')).version, (await ct('khac')).version]).toEqual([1, 0]);
    await expect(pgq('UPDATE kiot_point_program SET version = 9 WHERE tenant_id = $1', [A])).rejects.toThrow(/chỉ thêm/);
  });

  it('bán cho khách có mã: tích đúng số đã báo trước; hạng tính theo tổng đã tích trước đơn; khách lẻ chỉ báo trước', async () => {
    expect(await gia('6')).toEqual({ earn: 600, label: 'điểm', tier: 'Mới', multiplier: '1', details: [{ code: 'TIEN', title: 'Tích theo tiền', points: 600 }] });
    expect((await ban('6')).points_earned).toBe('0');
    const a = await ban('6', BA);
    expect(a.points_earned).toBe('600');
    expect(await gia('1', BA)).toMatchObject({ earn: 125, tier: 'Vàng', multiplier: '1.25' });
    const b = await ban('1', BA);
    expect([b.points_earned, (await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${b.sale_id}`))).points_earned]).toEqual(['125', '125']);
    const d = await diem(BA);
    expect(d).toMatchObject({ enabled: true, balance: '725', available: '725', total_earned: '725', tier: { key: 'vang', name: 'Vàng' }, next_tier: null, expiring_soon: null });
    expect(await lichSu(BA)).toEqual([['earn', '125', b.sale_no, ''], ['earn', '600', a.sale_no, '']]);
    expect(Math.round((Date.parse(d.history[0].expires_at) - Date.parse(d.history[0].at)) / 86_400_000)).toBe(365);
    expect((await k.goi('khac', 'GET', `/kiot/khach/${BA}/diem`)).statusCode).toBe(404);
  });

  it('danh sách khách ghi tên hạng theo tổng đã tích; khách chưa tích thì hạng đầu; cửa hàng chưa khai chương trình thì để trống', async () => {
    await k.ok(k.goi('tn', 'POST', '/kiot/khach', { phone: '0977000009', name: 'Khách chưa mua' }));
    const hang = async (ten: string) => (await k.ok(k.goi(ten, 'GET', '/kiot/khach?q=0977000'))).items.map((c: Row) => [c.code, c.tier]).sort();
    expect(await hang('tn')).toEqual([[BA, 'Vàng'], ['0977000009', 'Mới']]);
    await k.ok(k.goi('khac', 'POST', '/kiot/khach', { phone: BA, name: 'Khách nơi khác' }));
    expect(await hang('khac')).toEqual([[BA, '']]);
  });

  it('điểm theo mã hàng không tính dòng quà; tổng tính điểm là tổng sau giảm giá', async () => {
    const v = await ct(), policies = [...v.content.policies, CT({ code: 'MA', title: 'Theo mã', kind: 'item', items: [{ item_id: QUA, points: '7' }] })];
    await k.ok(luu({ ...v.content, policies }, v.version));
    const lines = [{ line_key: '1', item_id: AO, qty: '1', discount_gross: '20500', manual_reason: 'giảm' }, { line_key: '2', item_id: QUA, qty: '2' }, { line_key: '3', item_id: QUA, qty: '1', is_gift: true, manual_reason: 'tặng' }];
    expect(await gia('1', SAU, { lines })).toMatchObject({ earn: 293, details: [{ code: 'MA', points: 14 }, { code: 'TIEN', points: 279 }] });
    expect((await ban('1', SAU, { lines, payments: [{ method: 'TM', amount: '279500' }] })).points_earned).toBe('293');
    await k.ok(luu({ ...v.content, policies: policies.map((p: Row) => (p.code === 'MA' ? { ...p, active: false } : p)) }, v.version + 1));
  });

  it('đơn chờ tiền QR chưa tích; tiền về mới tích một lần; đơn huỷ không tích', async () => {
    const cho = (): Promise<Row> => ban('2', NAM, { payments: [{ method: 'QR', amount: '200000' }], qr_wait: true }), [a, b] = [await cho(), await cho()];
    expect([a.points_earned, (await pgq('SELECT 1 FROM kiot_point_entry WHERE tenant_id = $1 AND partner_code = $2', [A, NAM])).length]).toEqual(['0', 0]);
    for (let i = 0; i < 2; i++) await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${a.sale_id}/qr/xac-nhan`, { amount: '200000' }));
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${b.sale_id}/huy`, {}));
    expect(await lichSu(NAM)).toEqual([['earn', '200', a.sale_no, '']]);
  });

  it('trả hàng hoàn điểm theo tiền trả, trả hết thì hoàn đủ; đổi hàng hoàn điểm đơn cũ rồi tích đơn mới', async () => {
    const s = await ban('3', TU);
    const r1 = await tra(s, '1'), r2 = await tra(s, '2');
    expect(await lichSu(TU)).toEqual([['reverse', '-200', s.sale_no, r2.return_no], ['reverse', '-100', s.sale_no, r1.return_no], ['earn', '300', s.sale_no, '']]);
    expect(await diem(TU)).toMatchObject({ balance: '0', available: '0', total_earned: '0' });
    const cu = await ban('1', TU);
    const doi = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, reason: 'đổi cỡ', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: [{ line_key: '1', item_id: QUA, qty: '2' }], payments: [{ method: 'TM', amount: '100000' }] } }));
    expect(doi.sale.points_earned).toBe('200');
    expect((await diem(TU)).history.slice(0, 3).map((h: Row) => [h.kind, h.points])).toEqual([['earn', '200'], ['reverse', '-100'], ['earn', '100']]);
  });

  it('điểm quá hạn không dùng được ngay; lần ghi sau thêm dòng hết hạn đúng phần còn lại; báo điểm sắp hết hạn', async () => {
    const lui = (sale: Row, ngay: number) => pgq("UPDATE kiot_point_entry SET expires_at = now() + make_interval(days => $3) WHERE tenant_id = $1 AND ref_key = 'earn:' || $2", [A, sale.sale_id, ngay], true);
    const [a, b] = [await ban('2', SAU), await ban('1', SAU)];
    await tra(a, '1');
    await lui(a, -1); await lui(b, 10);
    const truoc = await diem(SAU);
    expect(truoc).toMatchObject({ balance: '493', available: '393', expiring_soon: { points: '100' } });
    await ban('1', SAU);
    const sau = await diem(SAU);
    expect(sau).toMatchObject({ balance: '493', available: '493', total_earned: '593' });
    expect(sau.history.slice(0, 2).map((h: Row) => [h.kind, h.points])).toEqual([['earn', '100'], ['expire', '-100']]);
    await ban('1', SAU);
    expect((await lichSu(SAU)).filter((h: string[]) => h[0] === 'expire')).toHaveLength(1);
    await expect(pgq('DELETE FROM kiot_point_entry WHERE tenant_id = $1', [A])).rejects.toThrow(/chỉ thêm/);
  });
});
