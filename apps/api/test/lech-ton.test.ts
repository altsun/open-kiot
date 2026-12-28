// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:00 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — chặn bán khi kho còn lệch với bản đối chiếu mà chưa giải trình. API và PostgreSQL thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Cong } from '../src/doi-chieu-ton/luat.js';
import { khung, pgq } from './quy-khung.js';

const A = 2_050_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', K1 = '', Q2 = '', K2 = '', AO = '', MU = '';
const ma = async (r: ReturnType<typeof k.goi>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const luat = (them: object = {}, ten = 'ql') => k.goi(ten, 'PUT', '/kiot/cai-dat/lech-ton', { enabled: true, all_day: true, ...them });
const nap = (lines: object[], ten = 'ql', source = 'Phần mềm cũ') => k.goi(ten, 'POST', '/kiot/lech-ton/ban-doi-chieu', { source, taken_at: '2026-12-28T06:00:00+07:00', lines });
const so = (kho: string, ao: string, mu: string) => [{ kho, sku: `ao${k.RUN}`, qty: ao }, { kho, sku: `MU${k.RUN}`, qty: mu }];
const xem = (quay = Q, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/lech-ton?quay=${quay}`));
const viet = (snapshot_id: string, item_id: string, note: string, ten = 'tn') => k.goi(ten, 'PUT', '/kiot/lech-ton/giai-trinh', { quay: Q, snapshot_id, item_id, note });
const can = (snapshot_id: string, quay = Q, ten = 'tn') => k.goi(ten, 'POST', '/kiot/lech-ton/can-hang', { quay, snapshot_id });
const ban = (quay = Q) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] });
const ton = async (kho = K1) => (await pgq('SELECT item_id, qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2', [A, kho])).reduce<Row>((m, r) => ({ ...m, [String(r.item_id)]: r.q }), {});

beforeAll(async () => {
  const ql = { tenant: A, role: 'kiot_quan_ly' as const, them: ['kiot:cau-hinh-sua'] };
  k = await khung('kiotlt', { ql, qlcn: { ...ql, branchScope: ['CN1'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] } });
  Q = `LA${k.RUN}`; Q2 = `LB${k.RUN}`; K1 = `K1${k.RUN}`; K2 = `K2${k.RUN}`;
  await k.quay(A, Q, K1, 'CN1'); await k.quay(A, Q2, K2, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, K1, '20'); MU = await k.hang('ql', `MU${k.RUN}`, K1, '10');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K2, lines: [{ item_id: AO, counted: '30' }] }));
});
afterAll(() => k?.dong());

describe('L4-LECH-TON', () => {
  it('khung giờ 06:30 đến trước 20:00; phạm vi mọi chi nhánh trừ nơi nêu tên, hoặc chỉ nơi nêu tên', async () => {
    const { apDung, trongGio } = await import('../src/doi-chieu-ton/luat.js');
    expect(['06:29', '06:30', '19:59', '20:00', '00:00'].map((g) => trongGio({ all_day: false }, g))).toEqual([false, true, true, false, false]);
    expect(trongGio({ all_day: true }, '23:00')).toBe(true);
    const c = (enabled: boolean, scope: Cong['scope']) => ['CN1', 'CN2'].map((b) => apDung({ enabled, scope, branches: ['CN1'], all_day: false, by: '', changed_at: null }, b));
    expect([c(true, 'all'), c(true, 'selected'), c(false, 'all'), c(false, 'selected')]).toEqual([[false, true], [true, false], [false, false], [false, false]]);
  });

  it('mặc định tắt: có bản đối chiếu lệch vẫn bán; chỉ người có quyền cấu hình, không bị giới hạn chi nhánh, được bật và nạp bản đối chiếu', async () => {
    expect(await k.ok(k.goi('ql', 'GET', '/kiot/cai-dat/lech-ton'))).toMatchObject({ enabled: false, scope: 'all', branches: [], all_day: false });
    expect([(await nap(so(K1, '99', '99'), 'tn')).statusCode, (await nap(so(K1, '99', '99'), 'qlcn')).statusCode, (await luat({}, 'tn')).statusCode, (await luat({}, 'qlcn')).statusCode]).toEqual([403, 403, 403, 403]);
    await k.ok(nap(so(K1, '99', '99')));
    expect(await xem()).toMatchObject({ blocked: false, reason: 'off', lines: [] });
    await k.ok(ban());
  });

  it('nạp bản đối chiếu: mã không có ở Kiot thì bỏ qua và báo lại; khai trùng hoặc không mã nào khớp thì từ chối', async () => {
    const r = await k.ok(nap([...so(K1, '18', '10'), { kho: K1, sku: 'LA-HOAC', qty: '3' }]));
    expect(r).toMatchObject({ line_count: 2, khos: [K1], unknown: ['LA-HOAC'] });
    expect(await ma(nap([...so(K1, '1', '1'), ...so(K1, '2', '2')]))).toEqual([400, 'LINE_DUPLICATE']);
    expect(await ma(nap([{ kho: K1, sku: 'LA-HOAC', qty: '3' }]))).toEqual([400, 'ITEM_UNKNOWN']);
  });

  it('bật lên: kho lệch thì không ra đơn và không ghi gì; xem lại là tính lại theo tồn hiện tại; kho không có trong bản đối chiếu vẫn bán', async () => {
    await k.ok(luat());
    const truoc = await ton();
    expect(truoc).toEqual({ [AO]: 19, [MU]: 10 });
    expect(await ma(ban())).toEqual([409, 'STOCK_DIFF_UNSETTLED']);
    expect(await ton()).toEqual(truoc);
    expect(await xem()).toMatchObject({ blocked: true, reason: 'diff', in_hours: true, hours: { from: '06:30', to: '20:00' }, kho: K1, snapshot: { source: 'Phần mềm cũ', taken_at: '2026-12-27T23:00:00.000Z' }, lines: [{ item_id: AO, expected: '18', on_hand: '19', diff: '1', note: '' }] });
    expect((await xem(Q2)).reason).toBe('not_in_snapshot');
    await k.ok(ban(Q2));
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K1, lines: [{ item_id: MU, counted: '4' }] }));
    expect((await xem()).lines.map((l: Row) => [l.item_id, l.diff])).toEqual([[MU, '-6'], [AO, '1']]); // lệch nhiều đứng trước
  });

  it('giải trình lưu dở theo từng mặt hàng và ghi chú chung, để trống là xoá; quầy chi nhánh khác không ghi được', async () => {
    const id = (await xem()).snapshot.id;
    await k.ok(viet(id, MU, 'Vỡ chưa báo')); await k.ok(viet(id, AO, 'nhầm')); await k.ok(viet(id, '', 'Đếm lại tối qua'));
    await k.ok(viet(id, AO, ''));
    const s = await xem();
    expect([s.general_note, s.lines.map((l: Row) => l.note)]).toEqual(['Đếm lại tối qua', ['Vỡ chưa báo', '']]);
    expect((await viet(id, MU, 'x', 'tn2')).statusCode).toBe(403);
    expect(await ma(viet('999999999', MU, 'x'))).toEqual([409, 'STOCK_DIFF_STALE']);
  });

  it('cân hàng: tồn về đúng bản đối chiếu bằng một phiếu kiểm kê, giữ lời giải trình, mở bán; hai người bấm cùng lúc chỉ cân một lần', async () => {
    const id = (await xem()).snapshot.id, rs = await Promise.all([k.ok(can(id)), k.ok(can(id))]);
    expect(rs.map((r: Row) => r.line_count).sort()).toEqual([0, 2]);
    const phieu = rs.find((r: Row) => r.line_count === 2).count_id;
    expect(await ton()).toEqual({ [AO]: 18, [MU]: 10 });
    expect((await pgq("SELECT reason, qty_base::float8 AS q FROM kiot_stock_move WHERE tenant_id = $1 AND source_doc_ref = $2 ORDER BY q", [A, phieu]))).toEqual([{ reason: 'adjust', q: -1 }, { reason: 'adjust', q: 6 }]);
    const [x] = await pgq('SELECT cach, count_id, note, by_actor, lines FROM kiot_doi_chieu_ton_xong WHERE tenant_id = $1 AND doi_chieu_id = $2 AND kho = $3', [A, id, K1]);
    expect(x).toMatchObject({ cach: 'can_hang', count_id: phieu, note: 'Đếm lại tối qua', by_actor: 'user:tn', lines: [{ item_id: MU, note: 'Vỡ chưa báo', on_hand: '4', expected: '10' }, { item_id: AO, note: '' }] });
    expect(await xem()).toMatchObject({ blocked: false, reason: 'settled' });
    await k.ok(ban()); await k.ok(ban()); // bán làm tồn khác bản đối chiếu, đã giải trình thì không hỏi lại
  });

  it('bản đối chiếu mới hỏi lại; vốn đã khớp thì ghi dấu ở đơn đầu và bán luôn; tắt công tắc hoặc miễn chi nhánh thì bán được', async () => {
    const m = await k.ok(nap(so(K1, '16', '10'))); // đúng tồn hiện tại
    await k.ok(ban()); await k.ok(ban());
    expect((await pgq('SELECT cach, count_id FROM kiot_doi_chieu_ton_xong WHERE tenant_id = $1 AND doi_chieu_id = $2', [A, m.snapshot_id]))).toEqual([{ cach: 'da_khop', count_id: '' }]);
    await k.ok(nap(so(K1, '1', '10')));
    expect(await ma(ban())).toEqual([409, 'STOCK_DIFF_UNSETTLED']);
    expect(await ma(can(m.snapshot_id))).toEqual([409, 'STOCK_DIFF_STALE']);
    await k.ok(luat({ branches: ['CN1'] })); await k.ok(ban());
    await k.ok(luat({ enabled: false })); await k.ok(ban());
    expect(await ma(can((await k.ok(nap(so(K1, '1', '10')))).snapshot_id))).toEqual([409, 'STOCK_DIFF_OFF']);
  });
  it('tồn kho còn do Open POS ghi thì không cân được: không có phiếu kiểm kê, kho vẫn chờ giải trình', async () => {
    await k.ok(luat()); const id = (await xem()).snapshot.id, truoc = await ton();
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', coalesce(settings->'kiot', '{}') || '{"cutover":"legacy"}') WHERE id = $1`, [A]);
    expect(await ma(can(id))).toEqual([409, 'CUTOVER_NO_SELL']);
    expect([await ton(), (await xem()).reason]).toEqual([truoc, 'diff']);
  });
});
