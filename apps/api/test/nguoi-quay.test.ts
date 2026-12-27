// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:04 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — cấp, thu hồi, bật, tắt giới hạn người dùng máy bán ở quầy, HTTP thật trên PostgreSQL (vai kiot_app, RLS bật).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_700_000 + (Date.now() % 9000) * 2, B = A + 1;
const CHU = `${A}01`, LAN = `${A}02`, MINH = `${A}03`, NGHI = `${A}04`, KHAC = `${B}01`; // số người dùng, trùng mã người gọi user:<số>
const PATH = '/kiot/cai-dat/nguoi-quay', Q1 = 'NQ01', Q2 = 'NQ02';
let k: Awaited<ReturnType<typeof khung>>, item = '';

const list = async (quay = Q1, extra = '', ai = CHU) => k.ok(k.goi(ai, 'GET', `${PATH}?quay=${quay}${extra}`));
const set = (user_id: string, allow: boolean, quay = Q1, ai = CHU) => k.goi(ai, 'PUT', PATH, { quay, user_id, allow });
const limit = (on: boolean, quay = Q1, ai = CHU) => k.goi(ai, 'PUT', `${PATH}/gioi-han`, { quay, on });
const quote = async (ai: string, quay = Q1) => (await k.goi(ai, 'POST', '/kiot/ban-hang/bao-gia', { quay, lines: [{ line_key: '1', item_id: item, qty: '1' }] })).statusCode;
const names = (d: { users: { id: string; allowed: boolean }[] }) => d.users.filter((u) => u.allowed).map((u) => u.id).sort();

beforeAll(async () => {
  const sua = ['kiot:cau-hinh-sua'];
  k = await khung('kiotnq', { [CHU]: { tenant: A, role: 'kiot_quan_ly', them: sua }, [LAN]: { tenant: A, role: 'kiot_thu_ngan' }, [MINH]: { tenant: A, role: 'kiot_thu_ngan' }, [KHAC]: { tenant: B, role: 'kiot_quan_ly', them: sua },
    ngoai: { tenant: A, role: 'kiot_quan_ly', them: sua, branchScope: ['CNKHAC'] } });
  for (const [id, tenant, ten, bat] of [[CHU, A, 'Chủ Quán', true], [LAN, A, 'Lan 100%', true], [MINH, A, 'Minh', true], [NGHI, A, 'Người Đã Nghỉ', false], [KHAC, B, 'Lan Cửa Hàng Khác', true]] as const) {
    await pgq(`INSERT INTO users (id, tenant_id, email, full_name, password_hash, role, is_active) VALUES ($1, $2, $3, $4, 'x', 'kiot_thu_ngan', $5)`, [id, tenant, `u${id}@vi-du.test`, ten, bat]);
  }
  await k.quay(A, Q1, 'KNQ', 'CNNQ'); await k.quay(A, Q2, 'KNQ', 'CNNQ'); await k.quay(B, Q1, 'KNQ', 'CNNQ');
  item = await k.hang(CHU, `NQ${k.RUN}`, 'KNQ', '50');
});
afterAll(() => k?.dong());

describe('P5-NQ ai được dùng máy bán ở quầy', () => {
  it('ban đầu ai cũng dùng được; danh sách chỉ có người của cửa hàng mình, tìm theo tên hoặc email, chia trang', async () => {
    const d = await list();
    expect([d.limited, d.allowed, d.total, names(d)]).toEqual([false, 0, 4, []]);
    expect(d.users.find((u: { id: string }) => u.id === NGHI)).toMatchObject({ name: 'Người Đã Nghỉ', active: false });
    expect(JSON.stringify(d)).not.toContain('password');
    expect((await list(Q1, `&q=${encodeURIComponent('100%')}`)).users.map((u: { id: string }) => u.id)).toEqual([LAN]);
    expect((await list(Q1, `&q=u${MINH}@`)).users.map((u: { id: string }) => u.id)).toEqual([MINH]);
    const trang2 = await list(Q1, '&size=3&page=2');
    expect([trang2.users.length, trang2.total]).toEqual([1, 4]);
    expect([await quote(LAN), await quote(MINH)]).toEqual([200, 200]);
  });
  it('chưa chọn ai thì không bật được; chọn người lúc đang mở thì chưa khoá ai', async () => {
    const r = await limit(true);
    expect([r.statusCode, r.json().error.details?.code ?? r.json().error.code]).toEqual([400, 'COUNTER_LIST_EMPTY']);
    expect((await set(LAN, true)).json().data).toEqual({ limited: false, allowed: 1 });
    expect(names(await list())).toEqual([LAN]);
    expect(await quote(MINH)).toBe(200);
  });
  it('bật: chỉ người có tên dùng được quầy đó, kể cả chủ cửa hàng; quầy khác và cửa hàng khác không đổi', async () => {
    expect((await limit(true)).json().data).toEqual({ limited: true, allowed: 1 });
    expect([await quote(LAN), await quote(MINH), await quote(CHU)]).toEqual([200, 403, 403]);
    expect([await quote(MINH, Q2), (await list(Q1, '', KHAC)).limited]).toEqual([200, false]);
    expect((await k.goi(MINH, 'POST', '/kiot/ban-hang', { quay: Q1, lines: [{ line_key: '1', item_id: item, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] })).body).toContain('QUAY_NOT_ASSIGNED');
    expect((await set(MINH, true)).json().data).toEqual({ limited: true, allowed: 2 });
    expect(await quote(MINH)).toBe(200);
    expect((await list(Q2)).users.find((u: { id: string }) => u.id === MINH)).toMatchObject({ allowed: false, counters: [Q1] });
  });
  it('thu hồi có hiệu lực ngay; không thu hồi được người cuối cùng; hai người thu hồi cùng lúc vẫn còn một', async () => {
    const two = await Promise.all([set(LAN, false), set(MINH, false)]);
    expect(two.map((r) => r.statusCode).sort()).toEqual([200, 400]);
    expect(two.find((r) => r.statusCode === 400)!.body).toContain('LAST_COUNTER_USER');
    const con = names(await list()), mat = con[0] === LAN ? MINH : LAN;
    expect(con).toHaveLength(1);
    expect([await quote(con[0]!), await quote(mat)]).toEqual([200, 403]);
  });
  it('tắt rồi bật lại: danh sách giữ nguyên, người đã thu hồi không quay lại', async () => {
    const truoc = names(await list());
    expect((await limit(false)).json().data).toEqual({ limited: false, allowed: 1 });
    expect([await quote(LAN), await quote(MINH), names(await list())]).toEqual([200, 200, truoc]);
    expect((await limit(true)).json().data).toEqual({ limited: true, allowed: 1 });
    expect(names(await list())).toEqual(truoc);
  });
  it('người của cửa hàng khác, quầy lạ, người chỉ xem, người ngoài chi nhánh: từ chối; mỗi lần đổi có dòng nhật ký', async () => {
    const codes = [await set(KHAC, true), await set(LAN, true, 'LA'), await limit(true, 'LA'), await set(LAN, true, Q1, LAN), await limit(false, Q1, LAN), await k.goi(LAN, 'GET', `${PATH}?quay=${Q1}`), await set(LAN, true, Q1, 'ngoai'), await k.goi('ngoai', 'GET', `${PATH}?quay=${Q1}`)].map((r) => r.statusCode);
    expect(codes).toEqual([404, 404, 404, 403, 403, 403, 403, 403]);
    const log = await pgq(`SELECT action, count(*)::int AS n FROM audit_logs WHERE tenant_id = $1 AND action LIKE 'kiot.counter-user.%' GROUP BY 1 ORDER BY 1`, [A]);
    expect(log.map((r) => r.action)).toEqual(['kiot.counter-user.limit', 'kiot.counter-user.set']);
  });
});
