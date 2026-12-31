// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — đơn chưa gửi của ca đang chốt.
// [2026-12-28 10:23 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — luật bán dự phòng trên máy: chế độ, dải số, hàng đợi gửi bù, tìm hàng, việc bị chặn. Kho ở đây là bản trong bộ nhớ; IndexedDB thật do E2E của việc nối màn kiểm.
import { describe, expect, it } from 'vitest';
import type { LocalStore } from '../src/core-candidate/local-store';
import type { OutboxStore, Queued } from '../src/core-candidate/outbox-store';
import { offlineBlock } from '../src/model/offline/allowed';
import { buildIndex, searchLocal } from '../src/model/offline/catalog';
import { codePool, tempCode, type CodeRange } from '../src/model/offline/code-pool';
import { noteFailure, noteSuccess, resume, setAllowed, shouldProbe, startMode, turnOff, turnOn } from '../src/model/offline/mode';
import { closeNote, leftOf, owedOf, replay, verdictOf, type OfflineSale } from '../src/model/offline/queue';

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
  const T = Date.parse('2026-12-28T10:00:00+07:00'), LAN = { cashierId: 'lan', caId: 'ca1' }, MAI = { cashierId: 'mai', caId: 'ca2' }, HAN = '2026-12-28T12:00:00+07:00';
  const dai = (id: string, o: typeof LAN, a: number, n: number, expiresAt = HAN): CodeRange => ({ ...o, id, expiresAt, codes: Array.from({ length: n }, (_, x) => `BL${a + x}`) });
  const quay = (kho = nho(), at = { now: T }) => ({ kho, at, a: codePool(kho, '1:Q1', () => at.now), b: codePool(kho, '1:Q1', () => at.now) });
  it('chưa có dải thì xin 50, còn từ 20 số thì thôi, còn 19 thì xin thêm cho đủ 50; mất trả lời thì gửi lại đúng khoá cũ', async () => {
    const { a, b } = quay();
    expect(await a.begin(LAN, 'k1')).toMatchObject({ key: 'k1', count: 50, returnCodes: [] });
    expect(await b.begin(LAN, 'k2')).toMatchObject({ key: 'k1', count: 50 });
    expect([await a.finish('khac', dai('d0', LAN, 900, 1)), await a.finish('k1', dai('d1', LAN, 1, 21))]).toEqual([false, true]);
    expect(await a.take(LAN)).toEqual({ rangeId: 'd1', code: 'BL1' });
    expect(await a.begin(LAN, 'k3')).toBeNull();
    await a.take(LAN);
    expect(await a.begin(LAN, 'k3')).toMatchObject({ key: 'k3', count: 31, returnCodes: [] });
    await a.finish('k3', dai('d2', LAN, 100, 31));
    expect(await a.peek(LAN)).toEqual({ left: 50, ready: true });
    const lay: string[] = [];
    for (let i = 0; i < 20; i++) { const x = await a.take(LAN); lay.push(`${x!.rangeId}/${x!.code}`); }
    expect([lay[0], lay[18], lay[19]]).toEqual(['d1/BL3', 'd1/BL21', 'd2/BL100']);
  });
  it('hai cửa sổ cùng lấy thì không ai trùng số; hết số hoặc dải hết hạn thì in mã tạm nhưng vẫn nêu dải; quầy khác, người khác không lấy được', async () => {
    const { a, b, kho, at } = quay();
    await a.begin(LAN, 'k1'); await a.finish('k1', dai('d1', LAN, 1, 4));
    expect((await Promise.all([a.take(LAN), b.take(LAN), a.take(LAN)])).map((x) => x?.code)).toEqual(['BL1', 'BL2', 'BL3']);
    expect([await a.take(MAI), await codePool(kho, '1:Q2', () => at.now).take(LAN)]).toEqual([null, null]);
    at.now = T + 2 * 3600_000;
    expect([await b.take(LAN), await b.peek(LAN)]).toEqual([{ rangeId: 'd1', code: null }, { left: 0, ready: true }]);
    expect(tempCode('0f'.repeat(12) + 'abcdef12')).toBe('DPABCDEF12');
  });
  it('đổi người hoặc đổi ca: số còn lại của dải cũ được rút ra trả, không ai lấy được nữa; mất trả lời rồi lại đổi người thì vẫn trả đủ', async () => {
    const { a, b } = quay();
    await a.begin(LAN, 'k1'); await a.finish('k1', dai('d1', LAN, 1, 2)); await a.take(LAN);
    expect(await a.begin(MAI, 'k2')).toMatchObject({ ...MAI, count: 50, returnCodes: ['BL2'] });
    expect(await b.take(LAN)).toBeNull();
    expect(await a.begin(LAN, 'k3')).toMatchObject({ ...LAN, key: 'k3', returnCodes: ['BL2'] });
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
const loi = (status: number | undefined, code?: string, queue?: string) => Object.assign(new Error('câu của máy chủ'), { status, code, ...(queue ? { details: { queue } } : {}) });
describe('gửi bù', () => {
  it('gửi theo thứ tự lập, đúng khoá và nội dung cũ; máy chủ lỗi thì dừng, đơn còn nguyên, lần sau gửi tiếp cùng khoá', async () => {
    const h = hangDoi(1, 2, 3), da: string[] = []; let hong = true;
    const send = async ({ key, seq, item: { body } }: Queued<Don>) => { da.push(`${seq}/${key}/${body.n}`); if (body.n === 2 && hong) throw loi(503, 'INTERNAL'); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send })).toMatchObject({ stop: 'down', sent: 1 });
    expect([h.keys(), h.rows[0]!.item.tries, h.rows[1]!.item.tries]).toEqual([['k2', 'k3'], 1, 0]);
    hong = false;
    expect(await replay({ store: h.store, scope: 'q', send })).toMatchObject({ stop: 'done', sent: 2 });
    expect([h.keys(), da]).toEqual([[], ['1/k1/1', '2/k2/2', '2/k2/2', '3/k3/3']]);
  });
  it('hết phiên thì dừng, giữ nguyên hàng đợi và không tính là một lần thử', async () => {
    const h = hangDoi(1, 2);
    expect(await replay({ store: h.store, scope: 'q', send: async () => { throw loi(401, 'UNAUTHORIZED'); } })).toMatchObject({ stop: 'login', sent: 0 });
    expect([h.keys(), h.rows[0]!.item.tries]).toEqual([['k1', 'k2'], 0]);
  });
  it('trả lời 200 mà không có mã đơn (trang chào wifi) thì đơn không rời hàng đợi', async () => {
    const h = hangDoi(1);
    expect(await replay({ store: h.store, scope: 'q', send: async () => ({}) as never })).toMatchObject({ stop: 'down', sent: 0 });
    expect(h.keys()).toEqual(['k1']);
  });
  it('máy chủ từ chối hẳn một đơn: giữ đơn đó kèm lý do, gửi tiếp đơn sau; không tự gửi lại, chỉ gửi khi thu ngân bấm', async () => {
    const h = hangDoi(1, 2), goi: string[] = [];
    const send = async ({ key }: Queued<Don>) => { goi.push(key); if (key === 'k1') throw loi(400, 'VALIDATION_ERROR'); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send })).toMatchObject({ stop: 'done', sent: 1 });
    expect([h.keys(), h.rows[0]!.item.refused, h.rows[0]!.item.tries]).toEqual([['k1'], 'câu của máy chủ', 1]);
    await replay({ store: h.store, scope: 'q', send });
    expect(goi).toEqual(['k1', 'k2']);
    await replay({ store: h.store, scope: 'q', send, retryRefused: true });
    expect([goi, h.rows[0]!.item.tries]).toEqual([['k1', 'k2', 'k1'], 2]);
  });
  it('cửa sổ khác đang gửi thì không gửi; cùng khoá không xếp hàng hai lần; đơn chờ duyệt được đếm kèm lý do', async () => {
    const h = hangDoi(1, 1); let ban = true, goi = 0;
    const locks = { request: async (_n: string, _o: unknown, f: (l: unknown) => unknown) => f(ban ? null : {}) } as unknown as LockManager, send = async () => { goi++; return { sale_id: 's', review: ['Giá đã đổi'] }; };
    expect([await replay({ store: h.store, scope: 'q', send, locks }), goi, h.keys()]).toEqual([{ stop: 'busy', sent: 0, pending: 0, review: [] }, 0, ['k1']]);
    ban = false;
    expect(await replay({ store: h.store, scope: 'q', send, locks })).toEqual({ stop: 'done', sent: 1, pending: 1, review: ['Giá đã đổi'] });
  });
  it('làm theo details.queue của máy chủ; không có thì 401, 403 phải đăng nhập lại, 400 của Kiot là từ chối, còn lại là tạm thời', () => {
    expect([loi(409, 'CONFLICT', 'hold'), loi(404, 'NOT_FOUND', 'hold'), loi(409, 'CONFLICT', 'retry'), loi(503, 'X', 'retry'), loi(429, 'X', 'retry'), loi(400, 'X', 'login')].map(verdictOf)).toEqual(['refused', 'refused', 'sick', 'down', 'down', 'login']);
    expect([loi(401, 'UNAUTHORIZED'), loi(403, 'FORBIDDEN'), loi(400, 'VALIDATION_ERROR')].map(verdictOf)).toEqual(['login', 'login', 'refused']);
    expect([loi(400), loi(404), loi(502), loi(undefined), new DOMException('x', 'TimeoutError'), null, loi(429, 'RATE_LIMITED')].map(verdictOf)).toEqual(['sick', 'sick', 'sick', 'down', 'down', 'down', 'down']);
    expect([loi(409, 'CONFLICT'), loi(422, 'X'), loi(500, 'X')].map(verdictOf)).toEqual(['sick', 'sick', 'sick']);
  });
  // [2026-12-30 05:54 PM Johnny Chu - Chu Hoàng Anh] MM-4 — một đơn luôn lỗi không chặn cả hàng đợi; máy chủ hỏng thật thì không đơn nào bị đánh dấu.
  it('một đơn luôn lỗi: hai lần đầu dừng, từ lần thứ ba thì gửi đơn sau; đơn sau đã nhận mới chuyển đơn lỗi sang xử lý tay', async () => {
    for (const [st, viec] of [[409], [422], [500], [404], [413], [409, 'retry']] as [number, string?][]) {
      const h = hangDoi(1, 2, 3), da: string[] = [];
      const send = async ({ key }: Queued<Don>) => { da.push(key); if (key === 'k1') throw loi(st, 'X', viec); return { sale_id: 's' }; }, gui = () => replay({ store: h.store, scope: 'q', send });
      expect([(await gui()).sent, (await gui()).sent, h.keys(), h.rows[0]!.item.refused]).toEqual([0, 0, ['k1', 'k2', 'k3'], undefined]);
      expect(await gui()).toMatchObject({ stop: 'done', sent: 2 });
      expect([h.keys(), h.rows[0]!.item.refused, da]).toEqual([['k1'], 'câu của máy chủ', ['k1', 'k1', 'k1', 'k2', 'k3', 'k1']]);
    }
  });
  it('máy chủ hỏng: mọi đơn đều lỗi thì không đơn nào bị đánh dấu dù thử bao nhiêu lần; sống lại giữa lượt thì đơn lỗi được thử lại trước khi đánh dấu', async () => {
    const h = hangDoi(1, 2, 3), gui = (send: (q: Queued<Don>) => Promise<{ sale_id: string }>) => replay({ store: h.store, scope: 'q', send });
    for (let i = 0; i < 12; i++) expect(await gui(async () => { throw loi(502, 'BAD_GATEWAY'); })).toMatchObject({ stop: 'down', sent: 0 });
    expect([h.keys(), h.rows.map((r) => r.item.refused), h.rows.every((r) => r.item.tries >= 3)]).toEqual([['k1', 'k2', 'k3'], [undefined, undefined, undefined], true]);
    let lan = 0;
    expect(await gui(async () => { if (++lan <= 2) throw loi(503, 'X'); return { sale_id: 's' }; })).toMatchObject({ stop: 'done', sent: 3 });
    expect(h.keys()).toEqual([]);
  });
  it('không có trả lời, hết giờ, 429, hết phiên, máy chủ bảo thử lại sau: dừng, không tính là một lần thử, không bỏ qua đơn', async () => {
    for (const e of [loi(undefined), new DOMException('x', 'TimeoutError'), loi(408, 'X'), loi(429, 'RATE_LIMITED'), loi(401, 'X'), loi(403, 'X'), loi(500, 'X', 'retry')]) {
      const h = hangDoi(1, 2); h.rows[0]!.item.tries = 9;
      let goi = 0;
      await replay({ store: h.store, scope: 'q', send: async () => { goi++; throw e; } });
      expect([goi, h.keys(), h.rows[0]!.item.tries, h.rows[0]!.item.refused]).toEqual([1, ['k1', 'k2'], 9, undefined]);
    }
  });
  it('đơn lỗi rồi mới mất mạng thì chưa đánh dấu; máy chủ trả lời từ chối riêng một đơn thì không báo là mất mạng', async () => {
    const h = hangDoi(1, 2, 3); h.rows[0]!.item.tries = 5;
    const send = async ({ key }: Queued<Don>) => { if (key === 'k1') throw loi(409, 'X'); if (key === 'k3') throw loi(undefined); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send })).toMatchObject({ stop: 'down', sent: 1 });
    expect([h.keys(), h.rows[0]!.item.refused]).toEqual([['k1', 'k3'], undefined]);
    const mot = hangDoi(1);
    for (let i = 0; i < 5; i++) expect(await replay({ store: mot.store, scope: 'q', send: async () => { throw loi(409, 'X'); } })).toMatchObject({ stop: 'stuck', sent: 0 });
    expect(mot.keys()).toEqual(['k1']);
  });
  it('thu ngân bấm gửi lại: đơn đã bị từ chối mà lại lỗi máy chủ thì vẫn để riêng, đơn khác vẫn được gửi', async () => {
    const h = hangDoi(1, 2); h.rows[0]!.item = { ...h.rows[0]!.item, refused: 'cũ', tries: 1 };
    const send = async ({ key }: Queued<Don>) => { if (key === 'k1') throw loi(500, 'X'); return { sale_id: 's' }; };
    expect(await replay({ store: h.store, scope: 'q', send, retryRefused: true })).toMatchObject({ sent: 1 });
    expect([h.keys(), h.rows[0]!.item.refused]).toEqual([['k1'], 'câu của máy chủ']);
  });
  it('đơn bị từ chối vẫn nằm trong số tiền chưa gửi khi chốt ca; ghi chú ca không quá 500 ký tự', async () => {
    const h = hangDoi(1, 2, 3); h.rows[1]!.item.refused = 'x';
    const l = leftOf(await h.store.list('q'));
    expect(l).toEqual({ waiting: 2, refused: 1, total: '30001.5' });
    const o = owedOf(await h.store.list('q'), '2000-01-01T00:00:00Z'); expect(o).toEqual({ count: 3, total: '30001.5' });
    expect(closeNote(o, ' mất mạng ', (v) => v)).toBe('Còn 3 đơn mất mạng chưa gửi (30001.5): mất mạng');
    expect(closeNote(o, 'a'.repeat(900), (v) => v)).toHaveLength(500);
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
