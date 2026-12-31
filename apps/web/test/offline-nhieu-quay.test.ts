// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — đổi người đứng quầy phải xin dải mới; đếm đơn chưa gửi khi chốt ca; máy chủ giả trả mã người đúng khuôn user:<id>.
// [2026-12-30 06:02 PM Johnny Chu - Chu Hoàng Anh] MM-5, MM-6 — đơn mất mạng của quầy khác trên cùng máy, số trên phiếu khác số máy chủ, gửi lại sau khi đơn đã rời hàng đợi, trình duyệt không mở được kho. Máy chủ giả theo BAN-MAT-MANG-v1.
import { describe, expect, it } from 'vitest';
import type { OutboxStore } from '../src/core-candidate/outbox-store';
import type { LocalStore } from '../src/core-candidate/local-store';
import { offlineEngine, type OfflineRow } from '../src/model/offline/engine';
import { offlineApi } from '../src/model/offline/offline-api';
import { saleApi, type QuoteAsk } from '../src/model/sale/api';
import { saleKey } from '../src/model/http';
import { memoryOutbox, memoryStore } from './offline-kho';

const T = Date.parse('2026-12-28T10:00:00+07:00'), KEY = saleKey(T);
const SUA = { item_id: 'id-SUA', sku: 'SUA', name: 'Sữa', barcodes: ['893'], main_unit: null, units: [{ unit: 'Hộp', ratio: '1', decimal: false }], shop_prices: {}, company_prices: { Hộp: '108000' }, is_main: false, tax_code: 'R08', send_tax: true, no_sale: false, internal: false, stock: '10', stock_at: 'x' };
const DAU = { shift: { ca_id: '9', opened_at: 'x', opened_by_name: 'Lan' }, require_shift: true, stock_policy: 'block', min_total: '1000', sale_window: { open: '06:30', close: '22:15' }, sources: [{ code: 'GAN', name: 'Gần shop', kind: 'shop', is_default: true }], gift_kho: null, payment_methods: ['TM'], programs: [], limits: { max_age_hours: 168, future_minutes: 5 } };
const loi = (status: number) => Object.assign(new Error(`lỗi ${status}`), { status, code: status === 0 ? 'NETWORK_ERROR' : 'X' });
const DONG = [{ line_key: 'a', item_id: 'id-SUA', unit: 'Hộp', qty: '2' }];
const hoi = (quay: string): QuoteAsk => ({ quay, lines: DONG, promo: { selected: [], coupons: [], gift_qty: {} } }), than = (quay: string) => ({ quay, lines: DONG, payments: [{ method: 'TM', amount: '216000' }], expected_total: '216000' });
type Gui = { cart: { quay: string }; intent_key: string; range_id: string; printed_no: string };

function may(o: { kv?: LocalStore; outbox?: OutboxStore<OfflineRow> } = {}) {
  const outbox = memoryOutbox<OfflineRow>(), song = { co: true, gui: undefined as ((b: Gui) => unknown) | undefined, ai: 'lan' }, da: string[] = [], xin: { quay: string; return_codes: string[] }[] = [];
  let so = 0, khoa = 0;
  const call = async (id: string, input: Record<string, unknown>) => {
    if (!song.co) throw loi(0);
    if (id === 'kiot.offline.bundle') return { unchanged: false, version: 'v1', server_time: new Date(T).toISOString(), next_cursor: null, head: { ...DAU, counter: { code: input.quay, name: 'Q', branch: 'CN', kho: 'K' } }, items: [SUA] };
    if (id === 'kiot.offline.range') { so += 100; xin.push(input as never); return { range_id: `D${so}`, codes: Array.from({ length: 30 }, (_, i) => `BL${so + i}`), expires_at: '2027-01-01T00:00:00+07:00', cashier: { id: `user:${song.ai}` }, ca_id: '9' }; }
    if (id === 'kiot.offline.submit') { const b = input as never as Gui; da.push(b.cart.quay); return song.gui?.(b) ?? { sale_id: 'S', sale_no: b.printed_no, printed_no: b.printed_no, outcome: 'posted', reasons: [] }; }
    if (id === 'kiot.sale.quote' || id === 'kiot.sale.confirm') return { quaServer: id };
    return {};
  };
  const e = offlineEngine({ call, kv: o.kv ?? memoryStore(), outbox: o.outbox ?? outbox, now: () => T, newId: () => `k${++khoa}`, device: 'm1' }), api = offlineApi(saleApi(call as never), e, () => T);
  e.allow(true);
  const dung = (quay: string, tenantId = '1') => e.open({ tenantId, userId: song.ai, quay });
  /** Mất mạng, bán một đơn, rồi có mạng lại; chưa gửi bù. */
  const ban = async (quay: string, key = KEY) => { song.co = false; e.turnOn(); const r = await api.confirm(than(quay), key, await api.quote(hoi(quay))); song.co = true; return r; };
  return { e, api, song, da, xin, dung, ban, conLai: () => outbox.rows.map((r) => r.scope) };
}

describe('MM-6 máy đổi quầy', () => {
  it('đổi quầy: thấy và gửi được đơn của quầy cũ, quầy đang đứng gửi trước; tắt công tắc cửa hàng vẫn vậy', async () => {
    const m = may();
    m.song.gui = () => { throw loi(0); };
    await m.dung('Q1'); await m.ban('Q1');
    await m.dung('Q2'); await m.ban('Q2', saleKey(T + 1));
    m.e.allow(false);
    await m.dung('Q2');
    expect([m.e.view().left.waiting, m.e.view().others]).toEqual([1, [{ quay: 'Q1', left: { waiting: 1, refused: 0, total: '216000' }, refused: [], denied: false }]]);
    m.song.gui = undefined; m.da.length = 0;
    await m.e.push();
    expect([m.da, m.conLai(), m.e.view().others, m.e.view().news?.sent]).toEqual([['Q2', 'Q1'], [], [], 2]);
  });
  it('đơn của đơn vị khác trên cùng máy: không hiện, không gửi, kể cả khi mã đơn vị này là phần đầu của mã kia', async () => {
    const m = may();
    m.song.gui = () => { throw loi(0); };
    await m.dung('Q1', '1'); await m.ban('Q1'); await m.dung('Q9', '12'); await m.ban('Q9', saleKey(T + 1));
    m.song.gui = undefined;
    for (const t of ['11', '2', '']) {
      if (t) await m.dung('Q1', t); else m.e.close();
      m.da.length = 0;
      await m.e.push(true);
      expect([m.e.view().others, m.e.view().left.waiting, m.da]).toEqual([[], 0, []]);
    }
    await m.dung('Q2', '1'); await m.e.push(true);
    expect([m.da, m.conLai()]).toEqual([['Q1'], ['12:Q9']]);
  });
  it('403 ở quầy khác: để lại, báo cần người đứng được quầy đó, không tự gửi lại mãi; 401 thì dừng hết và báo đăng nhập lại', async () => {
    const m = may();
    m.song.gui = () => { throw loi(0); };
    for (const [i, q] of ['Q1', 'Q2', 'Q3'].entries()) { await m.dung(q); await m.ban(q, saleKey(T + i)); }
    m.song.gui = (b) => { if (b.cart.quay === 'Q1') throw loi(403); return undefined; }; m.da.length = 0;
    await m.e.push();
    expect([m.da, m.conLai(), m.e.view().login, m.e.view().others.map((x) => [x.quay, x.denied])]).toEqual([['Q3', 'Q1', 'Q2'], ['1:Q1'], false, [['Q1', true]]]);
    await m.e.push();
    expect(m.da.length).toBe(3);
    await m.e.push(true);
    expect(m.da.length).toBe(4);
    m.song.gui = () => { throw loi(401); };
    await m.ban('Q3', saleKey(T + 9)); m.da.length = 0;
    await m.e.push(true);
    expect([m.da, m.e.view().login, m.conLai().sort()]).toEqual([['Q3'], true, ['1:Q1', '1:Q3']]);
  });
});

describe('MM-5 số trên phiếu và số trên máy chủ', () => {
  it('gửi đúng số đã in; máy chủ ghi số khác thì báo thu ngân cả hai số, giữ tới khi bấm OK', async () => {
    const m = may(), in_: string[] = [];
    m.song.gui = (b) => { in_.push(b.printed_no); return { sale_id: 'S', sale_no: 'HD-9', printed_no: b.printed_no, outcome: 'already_recorded', reasons: [] }; };
    await m.dung('Q1');
    const a = await m.ban('Q1');
    await m.e.push();
    m.song.gui = undefined;
    await m.ban('Q1', saleKey(T + 5)); await m.e.push();
    expect([in_, m.e.view().news]).toEqual([[a.sale_no], { sent: 2, review: [], renumbered: [{ printed: a.sale_no, now: 'HD-9' }] }]);
    m.e.seen();
    expect(m.e.view().news).toBeNull();
  });
  it('đơn đã gửi xong rồi mới bấm gửi lại cùng khoá: trả đúng phiếu cũ, không lập phiếu thứ hai, kể cả sau khi mở lại trang', async () => {
    const kv = memoryStore(), m = may({ kv });
    await m.dung('Q1');
    const cu = await m.ban('Q1');
    await m.e.push();
    expect(m.conLai()).toEqual([]);
    expect([(await m.ban('Q1')).sale_no, m.conLai()]).toEqual([cu.sale_no, []]);
    const sau = may({ kv });
    await sau.dung('Q1');
    expect([(await sau.ban('Q1')).sale_no, sau.conLai()]).toEqual([cu.sale_no, []]);
  });
});

it('trình duyệt không mở được kho trên máy: bán có mạng vẫn chạy, không tự bật dự phòng; bấm bán dự phòng thì báo không lưu được', async () => {
  const hong = new Proxy({}, { get: () => async () => { throw new DOMException('x', 'SecurityError'); } }) as never, m = may({ kv: hong, outbox: hong });
  await m.dung('Q1'); await m.e.keep(); await m.e.push();
  expect(await m.api.quote(hoi('Q1'))).toEqual({ quaServer: 'kiot.sale.quote' });
  expect(await m.api.confirm(than('Q1'), KEY)).toEqual({ quaServer: 'kiot.sale.confirm' });
  m.song.co = false;
  for (let i = 0; i < 4; i++) await expect(m.api.quote(hoi('Q1'))).rejects.toMatchObject({ status: 0 });
  expect([m.e.view().active, m.e.shop()]).toEqual([false, null]);
  await expect(m.e.sell(than('Q1'), KEY, {} as never)).rejects.toMatchObject({ code: 'OFFLINE_LOCAL', details: { code: 'OFFLINE_NOT_SAVED' } });
});

// người bán của đơn là người xin dải số, và người bán không được tự duyệt đơn của mình (BAN-MAT-MANG-v1 mục 4, 7)
describe('đổi người đứng quầy', () => {
  it('người mới xin dải mới, trả lại số người cũ chưa dùng; đơn của mỗi người gửi về đúng dải của người đó', async () => {
    const m = may(), gui: [string, string][] = [];
    m.song.gui = () => { throw loi(0); };
    await m.dung('Q1'); await m.ban('Q1');
    m.song.ai = 'mai';
    await m.dung('Q1');
    expect([m.xin.length, m.xin[1]!.return_codes.length, m.xin[1]!.return_codes.includes('BL100')]).toEqual([2, 29, false]);
    const r = await m.ban('Q1', saleKey(T + 1));
    expect(r.sale_no).toBe('BL200');
    m.song.gui = (b) => { gui.push([b.range_id, b.printed_no]); return undefined; };
    await m.e.push();
    expect([gui, m.conLai()]).toEqual([[['D100', 'BL100'], ['D200', 'BL200']], []]);
  });
  it('đổi người khi đang mất mạng: chưa có dải của mình thì không bán bằng dải của người cũ', async () => {
    const m = may();
    await m.dung('Q1');
    m.song.co = false; m.song.ai = 'mai';
    await m.dung('Q1');
    m.e.turnOn();
    expect([m.e.view().ready, m.e.view().codes]).toEqual([false, 0]);
    await expect(m.api.confirm(than('Q1'), KEY, await m.api.quote(hoi('Q1')))).rejects.toMatchObject({ details: { code: 'OFFLINE_NO_RANGE' } });
    expect(m.conLai()).toEqual([]);
  });
});

describe('chốt ca khi còn đơn chưa gửi', () => {
  it('đếm đơn của quầy từ lúc mở ca, cả khi màn bán đã đóng; đơn ca trước không tính; gửi bù ngay mở lại được quầy', async () => {
    const m = may(), LAN = { tenantId: '1', userId: 'lan', quay: 'Q1' }, iso = (ms: number) => new Date(ms).toISOString();
    m.song.gui = () => { throw loi(0); };
    await m.dung('Q1'); await m.ban('Q1');
    m.e.close();
    expect([await m.e.owed(LAN, iso(T)), await m.e.owed(LAN, iso(T + 1)), await m.e.owed({ ...LAN, quay: 'Q2' }, iso(T))]).toEqual([{ count: 1, total: '216000' }, { count: 0, total: '0' }, { count: 0, total: '0' }]);
    m.song.gui = undefined;
    await m.e.settle(LAN);
    expect([m.conLai(), await m.e.owed(LAN, iso(T))]).toEqual([[], { count: 0, total: '0' }]);
  });
});
