// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:38 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — công tắc, dải số phiếu và gói dữ liệu cho máy bán khi mất mạng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 9863, B = 9864;
let k: Awaited<ReturnType<typeof khung>>;
let Q1 = '', Q2 = '', X = '', Y = '', n = 0;
const P = '/kiot/ban-mat-mang';
const range = (body: Row, who = 'tn', key?: string) => k.goi(who, 'POST', `${P}/dai-so`, { quay: Q1, count: 3, device: 'may-1', ...body }, key);
const bundle = (q = '', who = 'tn') => k.goi(who, 'GET', `${P}/goi?quay=${Q1}${q}`);
const turn = (on: boolean) => k.ok(k.goi('ql', 'PUT', `${P}/cong-tac`, { on, reason: 'thử công tắc' }));
const code = async (r: ReturnType<typeof range>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const program = (them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `G${++n}${k.RUN}`, name: `CT ${n}`, kind: 'percent', active: true, rules: [{ type: 'percent', item_id: X, pct: '10' }], ...them }));

beforeAll(async () => {
  k = await khung('mmds', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, xa: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CNX'] }, qlB: { tenant: B, role: 'kiot_quan_ly' } });
  Q1 = `D1${k.RUN}`; Q2 = `D2${k.RUN}`;
  await k.quay(A, Q1, 'KD', 'CN01'); await k.quay(A, Q2, 'KD', 'CN01');
  await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [A]);
  X = await k.hang('ql', `DA${k.RUN}`, 'KD', '20', [{ unit: 'Thùng', ratio: 24 }]); Y = await k.hang('ql', `DB${k.RUN}`, 'KD', '0');
}, 120_000);
afterAll(async () => { if (k) await turn(false); await k?.dong(); });

describe('P-OFF — công tắc, dải số, gói dữ liệu', () => {
  it('mặc định tắt: máy bán thấy là tắt, không lấy được gói và dải số', async () => {
    await turn(false);
    expect((await k.ok(k.goi('tn', 'GET', '/kiot/cai-dat/cua-hang'))).offline_sale).toBe(false);
    expect(await code(range({}))).toEqual([409, 'OFFLINE_OFF']);
    expect(await code(bundle())).toEqual([409, 'OFFLINE_OFF']);
    expect((await k.goi('tn', 'PUT', `${P}/cong-tac`, { on: true, reason: 'thu ngân tự bật' })).statusCode).toBe(403);
    expect(await turn(true)).toEqual({ on: true });
    expect((await k.ok(k.goi('tn', 'GET', '/kiot/cai-dat/cua-hang'))).offline_sale).toBe(true);
  });

  it('dải số là số thật của quầy: hai dải và đơn có mạng không trùng nhau; gửi lại cùng khoá ra đúng dải cũ', async () => {
    const key = `dai-${k.RUN}-1`, a = await k.ok(range({}, 'tn', key)), again = await k.ok(range({}, 'tn', key)), b = await k.ok(range({ quay: Q2 }));
    const sale = await k.ban('tn', Q1, X, [{ method: 'TM', amount: '100000' }]);
    expect(again).toEqual(a);
    expect(a.codes).toHaveLength(3);
    expect(new Set([...a.codes, ...b.codes, sale.sale_no]).size).toBe(7);
    expect(a).toMatchObject({ quay: Q1, cashier: { id: 'user:tn' }, ca_id: null });
    expect(Date.parse(a.expires_at) - Date.parse(a.issued_at)).toBeLessThanOrEqual(168 * 3_600_000);
  });

  it('hai yêu cầu cùng lúc không nhận chung số nào', async () => {
    const all = (await Promise.all([1, 2, 3, 4].map(() => k.ok(range({ count: 5 }))))).flatMap((r) => r.codes as string[]);
    expect(new Set(all).size).toBe(20);
  });

  it('số trả lại được dùng tiếp; số đã có đơn, của máy khác, của quầy khác thì bỏ qua', async () => {
    const a = await k.ok(range({ count: 4 })), other = await k.ok(range({ count: 1, device: 'may-2' })), far = await k.ok(range({ count: 1, quay: Q2 }));
    const sale = await k.ban('tn', Q1, X, [{ method: 'TM', amount: '100000' }]);
    await pgq('UPDATE kiot_sale SET sale_no = $2 WHERE tenant_id = $1 AND doc_ref = $3', [A, a.codes[0], sale.sale_id], true);
    const next = await k.ok(range({ count: 4, return_codes: [...a.codes, ...other.codes, ...far.codes, 'HD-LA-1'] }));
    expect(next.codes).toHaveLength(4);
    expect(next.codes.slice(0, 3)).toEqual(a.codes.slice(1));
    for (const c of [a.codes[0], ...other.codes, ...far.codes]) expect(next.codes).not.toContain(c);
    const few = await k.ok(range({ count: 1, return_codes: next.codes }));
    expect(few.codes).toEqual([next.codes[0]]);
  });

  it('bắt buộc mở ca mà chưa mở thì không cấp; mở rồi thì dải ghi đúng ca', async () => {
    const rule = (on: boolean) => k.ok(k.goi('ql', 'PUT', '/kiot/ca/bat-buoc', { require_shift: on, reason: 'thử ca' }));
    await rule(true);
    try {
      expect(await code(range({}))).toEqual([409, 'SHIFT_REQUIRED']);
      const ca = await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q1, opening_cash: '0' }));
      expect((await k.ok(range({}))).ca_id).toBe(ca.ca_id);
      expect((await k.ok(bundle())).head).toMatchObject({ require_shift: true, shift: { ca_id: ca.ca_id } });
    } finally { await rule(false); }
  });

  it('người không được gán đứng quầy và người chi nhánh khác không lấy được dải số, gói', async () => {
    expect((await range({}, 'xa')).statusCode).toBe(403);
    expect((await bundle('', 'xa')).statusCode).toBe(403);
    await pgq(`INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, 'user:khac', 'test')`, [A, Q2]);
    expect((await range({ quay: Q2 })).statusCode).toBe(403);
    expect((await k.goi('tn', 'GET', `${P}/goi?quay=${Q2}`)).statusCode).toBe(403);
    expect((await k.goi('qlB', 'GET', `${P}/goi?quay=${Q1}`)).statusCode).toBeGreaterThanOrEqual(400);
  });

  it('hạn dải không vượt sang năm sau', async () => {
    const { expiryOf } = await import('../src/ban-mat-mang/dai-so.js');
    expect(expiryOf(new Date('2026-06-01T00:00:00Z')).toISOString()).toBe('2026-06-08T00:00:00.000Z');
    expect(expiryOf(new Date('2026-12-30T00:00:00Z')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
    expect(expiryOf(new Date('2026-12-31T18:00:00Z')).toISOString()).toBe('2027-01-07T18:00:00.000Z');
  });

  it('gói đủ hàng, giá theo ĐVT, thuế, tồn, và chia trang cùng một phiên bản', async () => {
    const sale = await k.ban('tn', Q1, X, [{ method: 'TM', amount: '100000' }]);
    const first = await k.ok(bundle('&limit=1')), seen: Row[] = [...first.items];
    for (let c = first.next_cursor; c;) { const p = await k.ok(bundle(`&limit=2000&cursor=${c}&version=${first.version}`)); expect(p.head).toBeUndefined(); expect(p.version).toBe(first.version); seen.push(...p.items); c = p.next_cursor; }
    expect(seen).toHaveLength(first.total_items);
    expect(new Set(seen.map((i) => i.item_id)).size).toBe(seen.length);
    expect(seen.find((i) => i.item_id === X)).toMatchObject({ sku: `DA${k.RUN}`, tax_code: 'R08', no_sale: false, internal: false, units: [{ unit: 'Chai', ratio: '1', decimal: false }, { unit: 'Thùng', decimal: false }], company_prices: { Chai: '100000.0000' } });
    expect(first.head).toMatchObject({ counter: { code: Q1, branch: 'CN01', kho: 'KD' }, stock_policy: 'block', min_total: '1000', payment_methods: ['TM', 'CK', 'POS'], limits: { max_age_hours: 168, future_minutes: 5 } });
    expect(first.head.sources.filter((s: Row) => s.is_default).map((s: Row) => s.code)).toEqual([sale.source_code]);
  });

  it('phiên bản đổi khi giá đổi, không đổi khi bán hàng; đang tải dở mà giá đổi thì phải tải lại', async () => {
    const v = (await k.ok(bundle('&limit=1'))).version;
    await k.ban('tn', Q1, X, [{ method: 'TM', amount: '100000' }]);
    expect(await k.ok(bundle(`&have=${v}`))).toMatchObject({ unchanged: true, version: v, live: { remaining: {} } });
    await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: Y, unit: 'Chai', kho: 'KD', gia: '70000' }));
    const now = await k.ok(bundle(`&have=${v}&limit=1`));
    expect(now.unchanged).toBe(false);
    expect(now.version).not.toBe(v);
    expect(await code(bundle(`&limit=1&cursor=${now.items[0].item_id}&version=${v}`))).toEqual([409, 'BUNDLE_CHANGED']);
  });

  it('chương trình thường áp được lúc mất mạng; mã giảm giá, sinh nhật, hạng, lô, hạn mức lượt thì không', async () => {
    const plain = await program({ options: { limits: { discount_qty: { total: '5' } } } });
    const off = await Promise.all([program({ kind: 'voucher', rules: [{ type: 'voucher', mode: 'amount', value: '1000' }] }), program({ auto_apply: false }), program({ options: { birthday: 'day' } }), program({ options: { member_tiers: ['vang'] } }),
      program({ rules: [{ type: 'percent', item_id: X, pct: '5', lots: { exp_within_days: 30 } }] }), program({ options: { limits: { uses: { per_shop: 1 } } } }), program({ options: { require_customer: ['tax_code'] } })]);
    const phone = await program({ options: { require_customer: ['phone', 'name'] } });
    const elsewhere = await program({ branches: ['CNX'] });
    const got = await k.ok(bundle('&limit=1')), list: Row[] = got.head.programs, by = (id: string) => list.find((p) => p.program.id === id);
    expect(by(plain.id)).toMatchObject({ offline: true, offline_reason: '', version: 1, remaining: { discountQty: '5' }, program: { kind: 'percent', rules: [{ type: 'percent', sku: `DA${k.RUN}`, pct: '10' }] } });
    expect(got.live.remaining[plain.id]).toMatchObject({ discountQty: '5' });
    expect(by(phone.id)).toMatchObject({ offline: true, require_customer: ['phone', 'name'] });
    for (const p of off) { expect(by(p.id)?.offline, p.code).toBe(false); expect(by(p.id)!.offline_reason).not.toBe(''); }
    expect(by(elsewhere.id)).toBeUndefined();
    // báo giá có mạng nêu đúng bản chương trình như trong gói
    const q = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q1, lines: [{ line_key: '1', item_id: X, qty: '1' }], promo: {} }));
    expect(q.promo.applied.length).toBeGreaterThan(0);
    for (const a of q.promo.applied) expect({ version: a.version, hash: a.hash }).toEqual({ version: by(a.program_id)!.version, hash: by(a.program_id)!.hash });
  });
});
