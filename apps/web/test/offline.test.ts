// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:23 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — luật bán dự phòng trên máy: chế độ, dải số, hàng đợi gửi bù, tìm hàng, việc bị chặn. Kho ở đây là bản trong bộ nhớ; IndexedDB thật do E2E của việc nối màn kiểm.
import { describe, expect, it } from 'vitest';
import type { LocalStore } from '../src/core-candidate/local-store';
import type { OutboxStore, Queued } from '../src/core-candidate/outbox-store';
import { offlineBlock } from '../src/model/offline/allowed';
import { buildIndex, searchLocal } from '../src/model/offline/catalog';
import { codePool, mergePool, needMore, tempCode } from '../src/model/offline/code-pool';
import { noteFailure, noteSuccess, resume, setAllowed, shouldProbe, startMode, turnOff, turnOn } from '../src/model/offline/mode';
import { closeNote, leftOf, replay, verdictOf, type OfflineSale } from '../src/model/offline/queue';

const on = setAllowed(startMode, true);
describe('chế độ dự phòng', () => {
  it('ba lỗi liên tiếp mới tự bật; có một lần trả lời ở giữa thì đếm lại; cửa hàng không mở công tắc thì không bao giờ bật', () => {
    expect(noteFailure(noteFailure(on)).active).toBe(false);
    expect(noteFailure(noteFailure(noteFailure(on))).active).toBe(true);
    expect(noteFailure(noteFailure(noteSuccess(noteFailure(noteFailure(on)), 0))).active).toBe(false);
    expect([1, 2, 3, 4].reduce((m) => noteFailure(m), startMode).active).toBe(false);
    expect([turnOn(startMode).active, resume(startMode, 2).active]).toEqual([false, false]);
  });
  it('tự bật thì máy chủ trả lời và hết đơn chờ mới tắt; bật tay chỉ tắt bằng tay; còn đơn chờ thì chưa tắt được', () => {
    const auto = noteFailure(noteFailure(noteFailure(on))), tay = turnOn(on);
    expect([noteSuccess(auto, 2).active, noteSuccess(auto, 0).active, noteSuccess(tay, 0).active]).toEqual([true, false, true]);
    expect([turnOff(tay, 1).active, turnOff(tay, 0).active, turnOff(tay, 0).manual]).toEqual([true, false, false]);
    expect([shouldProbe(auto, 0), shouldProbe(auto, 1), shouldProbe(tay, 0), shouldProbe(on, 0)]).toEqual([true, false, false, false]);
    expect([resume(on, 1).active, resume(on, 0).active, setAllowed(tay, false).active]).toEqual([true, false, false]);
  });
});

/** Mỗi lần gọi là một giao dịch, như IndexedDB. */
function nho(): LocalStore {
  const m = new Map<string, unknown>();
  return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, update: async (k, f) => { const x = f(m.get(k)); m.set(k, x.value); return x.result; } };
}
describe('dải số phiếu', () => {
  const T = Date.parse('2026-12-28T10:00:00+07:00'), so = (a: number, n: number) => Array.from({ length: n }, (_, i) => `BL${a + i}`);
  it('còn dưới 20 thì xin cho đủ 50; gộp dải bỏ số trùng, giữ thứ tự và hạn sớm hơn', () => {
    expect([needMore({ codes: [], expiresAt: null }), needMore({ codes: so(1, 19), expiresAt: null }), needMore({ codes: so(1, 20), expiresAt: null })]).toEqual([50, 31, 0]);
    const p = mergePool({ codes: ['BL1', 'BL2'], expiresAt: '2026-12-29T00:00:00Z' }, ['BL2', 'BL3'], '2026-12-28T23:00:00+07:00');
    expect(p).toEqual({ codes: ['BL1', 'BL2', 'BL3'], expiresAt: '2026-12-28T23:00:00+07:00' });
    expect(mergePool({ codes: [], expiresAt: '2026-12-01T00:00:00Z' }, ['BL9'], '2026-12-30T00:00:00Z').expiresAt).toBe('2026-12-30T00:00:00Z');
  });
  it('hai cửa sổ cùng lấy thì không ai trùng số; hết dải hoặc dải hết hạn thì dùng mã tạm; quầy khác có dải riêng', async () => {
    const kho = nho(); let now = T;
    const a = codePool(kho, '1:Q1', () => now), b = codePool(kho, '1:Q1', () => now);
    await a.add(so(1, 4), '2026-12-28T12:00:00+07:00');
    expect(await Promise.all([a.take(), b.take(), a.take()])).toEqual(['BL1', 'BL2', 'BL3']);
    expect(await codePool(kho, '1:Q2', () => now).take()).toBeNull();
    now = T + 2 * 3600_000;
    expect([await b.take(), (await a.peek()).codes]).toEqual([null, []]);
    expect((await a.add(['BL50'], '2026-12-29T12:00:00+07:00')).codes).toEqual(['BL50']);
    expect(tempCode('0f'.repeat(12) + 'abcdef12')).toBe('DPABCDEF12');
  });
});

type Don = OfflineSale<{ n: number }>;
function hangDoi(...n: number[]) {
  const rows: Queued<Don>[] = []; let seq = 0;
  const store: OutboxStore<Don> = {
    add: async (scope, key, item) => { if (rows.some((r) => r.key === key && r.scope === scope)) return false; rows.push({ seq: ++seq, scope, key, item }); return true; },
    list: async (scope) => rows.filter((r) => r.scope === scope), get: async (s) => rows.find((r) => r.seq === s),
    update: async (s, f) => { const r = rows.find((x) => x.seq === s); if (r) r.item = f(r.item); }, remove: async (s) => { const i = rows.findIndex((r) => r.seq === s); if (i >= 0) rows.splice(i, 1); },
  };
  for (const i of n) void store.add('q', `k${i}`, { v: 1, body: { n: i }, total: '10000.5', soldAt: '', no: `BL${i}`, tries: 0 });
  return { rows, store, keys: () => rows.map((r) => r.key) };
}
const loi = (status: number | undefined, code?: string) => Object.assign(new Error('câu của máy chủ'), { status, code });
const khongCo = async () => false;
describe('gửi bù', () => {
  it('gửi theo thứ tự lập, đúng khoá và nội dung cũ; máy chủ lỗi thì dừng, đơn còn nguyên, lần sau gửi tiếp cùng khoá', async () => {
    const h = hangDoi(1, 2, 3), da: string[] = []; let hong = true;
    const send = async (key: string, body: { n: number }) => { da.push(`${key}/${body.n}`); if (body.n === 2 && hong) throw loi(503, 'INTERNAL'); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send, find: khongCo })).toMatchObject({ stop: 'down', sent: 1 });
    expect([h.keys(), h.rows[0]!.item.tries, h.rows[1]!.item.tries]).toEqual([['k2', 'k3'], 1, 0]);
    hong = false;
    expect(await replay({ store: h.store, scope: 'q', send, find: khongCo })).toMatchObject({ stop: 'done', sent: 2 });
    expect([h.keys(), da]).toEqual([[], ['k1/1', 'k2/2', 'k2/2', 'k3/3']]);
  });
  it('hết phiên thì dừng, giữ nguyên hàng đợi và không tính là một lần thử', async () => {
    const h = hangDoi(1, 2);
    expect(await replay({ store: h.store, scope: 'q', send: async () => { throw loi(401, 'UNAUTHORIZED'); }, find: khongCo })).toMatchObject({ stop: 'login', sent: 0 });
    expect([h.keys(), h.rows[0]!.item.tries]).toEqual([['k1', 'k2'], 0]);
  });
  it('trả lời 200 mà không có mã đơn (trang chào wifi) thì đơn không rời hàng đợi', async () => {
    const h = hangDoi(1);
    expect(await replay({ store: h.store, scope: 'q', send: async () => ({}) as never, find: khongCo })).toMatchObject({ stop: 'down', sent: 0 });
    expect(h.keys()).toEqual(['k1']);
  });
  it('máy chủ từ chối hẳn một đơn: giữ đơn đó kèm lý do, gửi tiếp đơn sau; không tự gửi lại, chỉ gửi khi thu ngân bấm', async () => {
    const h = hangDoi(1, 2), goi: string[] = [];
    const send = async (key: string) => { goi.push(key); if (key === 'k1') throw loi(400, 'VALIDATION_ERROR'); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send, find: khongCo })).toMatchObject({ stop: 'done', sent: 1 });
    expect([h.keys(), h.rows[0]!.item.refused, h.rows[0]!.item.tries]).toEqual([['k1'], 'câu của máy chủ', 1]);
    await replay({ store: h.store, scope: 'q', send, find: khongCo });
    expect(goi).toEqual(['k1', 'k2']);
    await replay({ store: h.store, scope: 'q', send, find: khongCo, retryRefused: true });
    expect([goi, h.rows[0]!.item.tries]).toEqual([['k1', 'k2', 'k1'], 2]);
  });
  it('khoá đã gửi với nội dung khác: tra thấy đơn thì coi như đã gửi, tra không thấy thì giữ lại, tra không được thì dừng', async () => {
    const send = async () => { throw loi(409, 'IDEMPOTENCY_CONFLICT'); }, chay = async (find: (k: string) => Promise<boolean>) => { const h = hangDoi(1); const r = await replay({ store: h.store, scope: 'q', send, find }); return [r.stop, r.sent, h.keys().length, h.rows[0]?.item.refused !== undefined]; };
    expect(await chay(async () => true)).toEqual(['done', 1, 0, false]);
    expect(await chay(khongCo)).toEqual(['done', 0, 1, true]);
    expect(await chay(async () => { throw loi(undefined, 'NETWORK_ERROR'); })).toEqual(['down', 0, 1, false]);
    expect(await chay(async () => { throw loi(401, 'UNAUTHORIZED'); })).toEqual(['login', 0, 1, false]);
  });
  it('cửa sổ khác đang gửi thì không gửi; cùng khoá không xếp hàng hai lần; đơn chờ duyệt được đếm kèm lý do', async () => {
    const h = hangDoi(1, 1); let ban = true, goi = 0;
    const locks = { request: async (_n: string, _o: unknown, f: (l: unknown) => unknown) => f(ban ? null : {}) } as unknown as LockManager, send = async () => { goi++; return { sale_id: 's', review: ['Giá đã đổi'] }; };
    expect([await replay({ store: h.store, scope: 'q', send, find: khongCo, locks }), goi, h.keys()]).toEqual([{ stop: 'busy', sent: 0, pending: 0, review: [] }, 0, ['k1']]);
    ban = false;
    expect(await replay({ store: h.store, scope: 'q', send, find: khongCo, locks })).toEqual({ stop: 'done', sent: 1, pending: 1, review: ['Giá đã đổi'] });
  });
  it('lỗi không mang mã của máy chủ Kiot (nginx, hết giờ, lỗi đĩa) là tạm thời, không phải từ chối', () => {
    expect([loi(404), loi(502), loi(undefined), new DOMException('x', 'TimeoutError'), null, loi(429, 'RATE_LIMITED'), loi(408, 'X')].map(verdictOf)).toEqual(Array(7).fill('down'));
    expect([loi(403, 'FORBIDDEN'), loi(409, 'CONFLICT')].map(verdictOf)).toEqual(['refused', 'refused']);
  });
  it('đơn bị từ chối vẫn nằm trong số tiền chưa gửi khi chốt ca; ghi chú ca không quá 500 ký tự', async () => {
    const h = hangDoi(1, 2, 3); h.rows[1]!.item.refused = 'x';
    const l = leftOf(await h.store.list('q'));
    expect(l).toEqual({ waiting: 2, refused: 1, total: '30001.5' });
    expect(closeNote(l, ' mất mạng ', (v) => v)).toBe('Còn 3 đơn mất mạng chưa gửi (30001.5): mất mạng');
    expect(closeNote(l, 'a'.repeat(900), (v) => v)).toHaveLength(500);
  });
});

describe('tìm hàng trên máy', () => {
  const h = (item_id: string, sku: string, name: string, ...barcodes: string[]) => ({ item_id, sku, name, barcodes, tax_code: 'R08', qty_available: '1', units: [] });
  const x = buildIndex([h('1', 'AO1', 'Áo thun bé trai', '893001/893002'), h('2', 'AO10', 'Áo len'), h('3', 'QUAN', 'Quần áo trẻ em'), h('4', 'BAO1', 'Balo'), h('5', 'TRUNG', 'Đồ chơi', '893001')]);
  const tim = (q: string, n = 20) => searchLocal(x, q, n).map((i) => i.item_id + (i.exact ? '!' : ''));
  it('trùng mã đứng đầu, rồi mã bắt đầu bằng, tên bắt đầu bằng, tên hoặc mã có chứa; gõ không dấu vẫn thấy', () => {
    expect(tim('ao1')).toEqual(['1!', '2', '4']);
    expect(tim('ao')).toEqual(['2', '1', '4', '3']);
    expect([tim('áo be'), tim('do choi'), tim('ao', 1), tim('  '), tim('khong co')]).toEqual([['1'], ['5'], ['2'], [], []]);
  });
  it('một ô mã vạch nhiều mã thì mã nào cũng quét được; hai mặt hàng cùng mã vạch thì trả cả hai để thu ngân chọn', () => {
    expect([tim('893002'), tim('893001')]).toEqual([['1!'], ['1!', '5!']]);
  });
});

it('bán dự phòng chặn đổi hàng, ghi nợ, ship thu hộ, đổi điểm, voucher, QR; tiền mặt, thẻ, chuyển khoản thì bán được', () => {
  const chan = (tab: object, them: object = {}) => offlineBlock({ tab, ship: '0', methods: ['TM'], ...them } as Parameters<typeof offlineBlock>[0]);
  expect([chan({ exchange: {} }), chan({}, { debt: '1000' }), chan({}, { ship: '20000' }), chan({ redeem: ['a'] }), chan({ vouchers: ['a'] }), chan({}, { methods: ['TM', 'VOUCHER'] }), chan({}, { methods: ['TM', 'QR'] })])
    .toEqual(['exchange', 'debt', 'ship', 'redeem', 'voucher', 'voucher', 'qr']);
  expect(chan({ redeem: [], vouchers: [] }, { methods: ['TM', 'POS', 'CK'] })).toBeNull();
});
