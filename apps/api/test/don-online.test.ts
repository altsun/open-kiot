// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online qua API thật trên PostgreSQL thử: cửa hàng xử lý, bot giả lập gửi đơn, chia đơn, thu tiền.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_440_000 + (Date.now() % 9000), B = A + 10_000, kho = mkdtempSync(join(tmpdir(), 'kiot-ol-'));
process.env.DATA_DIR = kho;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', Q2 = '', QB = '', AO = '', SKU = '', n = 0;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.from('x')]).toString('base64');
const ma = async (r: Promise<any>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? x.json().error?.code ?? '']; };
const goi = (ten: string, path: string, body?: object) => k.goi(ten, body ? 'POST' : 'GET', `/kiot/don-online${path}`, body), xong = (ten: string, path: string, body?: object): Promise<Row> => k.ok(goi(ten, path, body));
const ev = () => `ev-${k.RUN}-${++n}`, sdt = () => `09${String(10_000_000 + (Date.now() % 1_000_000) * 10 + (++n % 10)).slice(0, 8)}`;
const don = (o: Row = {}) => ({ customer_name: 'Lan', phone: sdt(), address: '12 Lê Lợi', lines: [{ sku: SKU, name: 'Hàng', unit: 'Chai', qty: '1', price: '100000' }], ...o });
/** Đơn bot gửi thẳng cửa hàng CN1. */
const bot = async (o: Row = {}): Promise<Row> => (await xong('bot', '/bot/don', don({ external_ref: `X-${k.RUN}-${++n}`, source: 'fb', branch: 'CN1', ...o }))).order;
const viec = (o: Row, path: string, body: Row): Promise<Row> => xong('bot', `/bot/don/${o.code}${path}`, { event_id: ev(), ...body });
const buoc = (o: Row, to: string) => goi('tn', `/${o.id}/buoc`, { to }), xem = (o: Row, ten = 'tn') => xong(ten, `/${o.id}`);
const thu = (o: Row, them: Row = {}, ten = 'tn') => k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }], online_id: o.id, ...them });
const ds = (status: string, q = '', quay = Q, ten = 'tn') => xong(ten, `?${new URLSearchParams({ quay, status, q })}`);

beforeAll(async () => {
  k = await khung('kiotol', { ql: { tenant: A, role: 'kiot_quan_ly' }, chu: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, bot: { tenant: A, role: 'kiot_thu_ngan', them: ['kiot:don-online-bot'], bo: ['kiot:don-online', 'kiot:ban-hang-lap'] }, khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:don-online-bot'] } });
  Q = `OA${k.RUN}`; Q2 = `OB${k.RUN}`; QB = `OC${k.RUN}`; SKU = `OL${k.RUN}`;
  await k.quay(A, Q, `KO${k.RUN}`, 'CN1'); await k.quay(A, Q2, `KO${k.RUN}`, 'CN2'); await k.quay(B, QB, `KO${k.RUN}`, 'CN1');
  AO = await k.hang('ql', SKU, `KO${k.RUN}`, '100');
});
afterAll(async () => { await k?.dong(); rmSync(kho, { recursive: true, force: true }); });

describe('L2-ONLINE cửa hàng xử lý đơn', () => {
  it('lập tay: cấp mã OL, chỉ nhận mã hàng có thật; sửa ghi lại từ gì sang gì, sửa y như cũ thì không ghi', async () => {
    expect(await ma(goi('tn', '', { ...don({ lines: [{ sku: 'KHONG-CO', qty: '1' }] }), quay: Q }))).toEqual([400, 'ONLINE_SKU_UNKNOWN']);
    const o = await xong('tn', '', { ...don({ ship_fee: '30000' }), quay: Q });
    expect(o).toMatchObject({ code: expect.stringMatching(/^OL\d{10,}$/), source: 'tay', status: 'new', branch: 'CN1', waiting: false, unseen: 0, created_by_name: 'tn', lines: [{ sku: SKU, item_id: AO }] });
    expect(await xong('tn', `/${o.id}/sua`, { patch: { ship_fee: '30000.00', customer_name: 'Lan' } })).toMatchObject({ applied: false });
    const s = await xong('tn', `/${o.id}/sua`, { patch: { address: '', lines: [{ sku: SKU, qty: '2' }] } });
    expect([s.applied, s.address, s.lines[0].qty, s.events.at(-1).kind, s.events.at(-1).data.changes.address]).toEqual([true, '', '2', 'lines_changed', { from: '12 Lê Lợi', to: '' }]);
    expect(await ma(goi('tn', `/${o.id}/sua`, { patch: {} }))).toEqual([400, 'ONLINE_NO_CHANGE']);
  });

  it('các bước: xác nhận, giao đi; bấm lại không ghi thêm; đang giao thì không sửa, không hẹn, không còn "khách huỷ"', async () => {
    const o = await bot();
    expect(await ma(goi('tn', `/${o.id}/huy`, { kind: 'bom', reason: 'không nghe máy' }))).toEqual([400, 'ONLINE_CANCEL_KIND']);
    await k.ok(buoc(o, 'confirmed')); expect((await k.ok(buoc(o, 'confirmed'))).applied).toBe(false);
    expect(await ma(goi('tn', `/${o.id}/hen-lai`, { at: '2020-01-01T00:00:00Z' }))).toEqual([400, 'ONLINE_APPOINTMENT']);
    expect(await xong('tn', `/${o.id}/hen-lai`, { at: '2099-01-01T02:00:00Z', note: 'gọi lại' })).toMatchObject({ status: 'confirmed', appointment_note: 'gọi lại', bom_count: 0 });
    await k.ok(buoc(o, 'shipping'));
    expect(await Promise.all([ma(buoc(o, 'confirmed')), ma(goi('tn', `/${o.id}/sua`, { patch: { note: 'x' } })), ma(goi('tn', `/${o.id}/hen-lai`, { at: '2099-01-01T02:00:00Z' })), ma(goi('tn', `/${o.id}/huy`, { kind: 'customer', reason: 'đổi ý' }))])).toEqual([[409, 'ONLINE_STATUS'], [409, 'ONLINE_STATUS'], [409, 'ONLINE_STATUS'], [400, 'ONLINE_CANCEL_KIND']]);
    expect((await xem(o)).events.map((e: Row) => e.kind)).toEqual(['created', 'confirmed', 'rescheduled', 'shipping']);
  });

  it('khách bom đếm theo số điện thoại ở mọi cửa hàng, không đếm chính đơn đó; khách huỷ thì không đếm', async () => {
    const phone = sdt(), a = await bot({ phone }), b = await bot({ phone, branch: 'CN2' }), c = await bot({ phone });
    await k.ok(buoc(a, 'shipping'));
    expect(await xong('tn', `/${a.id}/huy`, { kind: 'bom', reason: 'không nhận' })).toMatchObject({ status: 'cancelled', cancel_kind: 'bom', bom_count: 0 });
    await xong('tn', `/${c.id}/huy`, { kind: 'customer', reason: 'đổi ý' });
    expect((await xem(b, 'tn2')).bom_count).toBe(1);
    expect((await xong('tn2', '/bom')).rows.find((r: Row) => r.phone === phone)).toMatchObject({ count: 1, last_code: a.code, last_reason: 'không nhận' });
    expect(await ma(goi('tn', `/${a.id}/huy`, { kind: 'shop', reason: 'lần nữa' }))).toEqual([200, '']);
    expect((await xem(a)).cancel_kind).toBe('bom');
  });

  it('danh sách theo cửa hàng, bộ lọc, tìm; số đếm việc phải làm; đã xem thì hết dấu', async () => {
    const o = await bot({ customer_name: `Khách ${k.RUN}` });
    await k.ok(buoc(o, 'confirmed')); await xong('tn', `/${o.id}/da-xem`, {});
    const truoc = (await ds('open')).counts;
    await viec(o, '/nhan', { text: 'giao sau 5h' });
    const l = await ds('feedback', `Khách ${k.RUN}`);
    expect([l.rows.length, l.rows[0].unseen, l.rows[0].last_feedback, l.counts.feedback - truoc.feedback, l.counts.todo - truoc.todo]).toEqual([1, 1, 'note', 1, 1]);
    expect([await xong('tn', `/${o.id}/da-xem`, {}), await xong('tn', `/${o.id}/da-xem`, {}), (await ds('feedback', o.code)).rows.length]).toEqual([{ changed: true }, { changed: false }, 0]);
    expect([(await ds('confirmed', o.phone)).rows.length, (await ds('any', '%')).rows.length, (await ds('any', o.code, Q2)).rows.length]).toEqual([1, 0, 0]);
    expect([(await goi('tn2', `/${o.id}`)).statusCode, (await goi('khac', `/${o.id}`)).statusCode, (await goi('bot', `/${o.id}`)).statusCode]).toEqual([403, 404, 403]);
  });
});

describe('L2-ONLINE bot giả lập', () => {
  it('gửi lại cùng mã đơn: một đơn, chỉ thêm tin nhắn mới; tám lần cùng lúc cũng một đơn', async () => {
    const body = don({ external_ref: `R-${k.RUN}`, branch: 'CN1', messages: [{ id: 'm1', at: '2026-12-27T01:00:00Z', text: 'còn hàng không' }] });
    const r = await Promise.all(Array.from({ length: 8 }, () => xong('bot', '/bot/don', body)));
    expect([r.filter((x) => x.created).length, new Set(r.map((x) => x.order.code)).size]).toEqual([1, 1]);
    const lai = await xong('bot', '/bot/don', { ...body, messages: [...body.messages, { id: 'm2', at: '2026-12-27T01:01:00Z', text: 'ảnh đây', file: { data: PNG } }] });
    expect([lai.created, lai.order.messages.map((m: Row) => m.id), lai.order.events.filter((e: Row) => e.kind === 'messages').length]).toEqual([false, ['m1', 'm2'], 1]);
    const f = lai.order.messages[1].file, khac = await bot();
    expect(await xong('tn', `/${lai.order.id}/tep/${f.id}`)).toEqual({ name: 'anh.jpg', content_type: 'image/png', data: PNG });
    expect((await goi('tn', `/${khac.id}/tep/${f.id}`)).statusCode).toBe(404);
    expect(await ma(goi('bot', `/bot/don/${khac.code}/hoi-thoai`, { event_id: ev(), messages: [{ id: 'z', at: '2026-12-27T01:00:00Z', file: { data: Buffer.from('<svg/>').toString('base64') } }] }))).toEqual([400, 'ONLINE_FILE']);
  });

  it('đang giao: sửa, huỷ thành yêu cầu; cửa hàng nhận sửa thì đơn đổi, nhận huỷ thì là khách bom; gửi lại cùng sự kiện không làm lại', async () => {
    const o = await bot(); await k.ok(buoc(o, 'shipping'));
    const e1 = ev(), sua = await xong('bot', `/bot/don/${o.code}/sua`, { event_id: e1, patch: { address: '99 Trần Phú' } });
    expect([sua.applied, sua.order.address, sua.order.open_requests]).toEqual([false, '12 Lê Lợi', 1]);
    expect(await xong('bot', `/bot/don/${o.code}/sua`, { event_id: e1, patch: { address: '99 Trần Phú' } })).toMatchObject({ replayed: true, order: { open_requests: 1 } });
    expect(await xong('tn', `/${o.id}/yeu-cau/${sua.request_id}`, { accept: true })).toMatchObject({ address: '99 Trần Phú', open_requests: 0 });
    expect(await ma(goi('tn', `/${o.id}/yeu-cau/${sua.request_id}`, { accept: false }))).toEqual([409, 'ONLINE_REQUEST_DONE']);
    const h1 = await viec(o, '/huy', { reason: 'không mua nữa' });
    expect(await xong('tn', `/${o.id}/yeu-cau/${h1.request_id}`, { accept: false, note: 'đang tới' })).toMatchObject({ status: 'shipping' });
    const h2 = await viec(o, '/huy', { reason: 'không mua nữa' });
    expect(await xong('tn', `/${o.id}/yeu-cau/${h2.request_id}`, { accept: true })).toMatchObject({ status: 'cancelled', cancel_kind: 'bom', cancel_reason: 'không mua nữa' });
  });

  it('chưa giao thì bot sửa, huỷ được ngay; báo chuyển khoản có ảnh; mã sự kiện của đơn khác thì từ chối', async () => {
    const o = await bot(), e = ev();
    expect(await xong('bot', `/bot/don/${o.external_ref}/chuyen-khoan`, { event_id: e, amount: '100000', reference: 'FT1', file: { name: 'ck.png', data: PNG } })).toMatchObject({ applied: true, order: { payment_notice: { amount: '100000', reference: 'FT1' }, unseen: 1 } });
    const k2 = await bot();
    expect(await ma(goi('bot', `/bot/don/${k2.code}/huy`, { event_id: e }))).toEqual([409, 'ONLINE_EVENT_REUSED']);
    expect(await viec(o, '/huy', {})).toMatchObject({ applied: true, order: { status: 'cancelled', cancel_kind: 'customer' }, actions: ['messages', 'note'] });
    expect(await ma(goi('bot', `/bot/don/${o.code}/chuyen-khoan`, { event_id: ev(), amount: '1' }))).toEqual([409, 'ONLINE_STATUS']);
  });

  it('khiếu nại chỉ nhận khi hàng đã đi; đóng phải ghi kết quả; bot hỏi "có gì mới" chỉ thấy việc của cửa hàng', async () => {
    const o = await bot();
    expect(await ma(goi('bot', `/bot/don/${o.code}/khieu-nai`, { event_id: ev(), content: 'móp' }))).toEqual([409, 'ONLINE_STATUS']);
    await k.ok(buoc(o, 'shipping'));
    const r = await viec(o, '/khieu-nai', { kind: 'damaged', content: 'móp', files: [{ data: PNG }] }), c = `/${o.id}/khieu-nai/${r.complaint_id}`;
    expect([r.order.open_complaints, r.order.complaints[0].files.length, (await ds('attention', o.code)).rows.length]).toEqual([1, 1, 1]);
    expect(await ma(goi('tn', c, { status: 'resolved', result: 'ok' }))).toEqual([400, 'ONLINE_RESULT']);
    expect((await xong('tn', c, { status: 'resolved', result: 'đổi hộp mới' })).open_complaints).toBe(0);
    expect(await ma(goi('tn', c, { status: 'processing' }))).toEqual([409, 'ONLINE_COMPLAINT_DONE']);
    await xong('tn', `/${o.id}/nhan-khach`, { text: 'Shop giao lại chiều nay' });
    const tat: Row[] = []; let since = '0', more = true;
    while (more) { const p = await xong('bot', `/bot/moi?since=${since}&limit=5`); tat.push(...p.events); since = p.cursor; more = p.more; }
    expect(tat.filter((e) => e.code === o.code).map((e) => e.kind)).toEqual(['shipping', 'complaint_updated', 'shop_notice']);
    expect(new Set(tat.map((e) => e.id)).size).toBe(tat.length);
    expect(await xong('bot', `/bot/moi?since=${since}`)).toEqual({ events: [], cursor: since, more: false });
  });
});

describe('L2-ONLINE chia đơn và thu tiền', () => {
  it('chờ chia: cửa hàng chưa thấy, chưa làm gì được; quản lý chia, chuyển; bật tự chia thì vào thẳng', async () => {
    const w = await bot({ dispatch: true });
    expect([w.waiting, (await ds('any', w.code)).rows.length, await ma(buoc(w, 'confirmed')), await ma(goi('tn', '/cho-chia')), await ma(thu(w))]).toEqual([true, 0, [409, 'ONLINE_WAITING'], [403, 'FORBIDDEN'], [409, 'ONLINE_BRANCH']]);
    expect((await xong('ql', '/cho-chia'))).toMatchObject({ branches: ['CN1', 'CN2'], auto: { on: false }, rows: expect.arrayContaining([expect.objectContaining({ code: w.code })]) });
    expect(await ma(goi('ql', `/${w.id}/chia`, { branch: 'CN9' }))).toEqual([400, 'ONLINE_BRANCH_UNKNOWN']);
    expect(await xong('ql', `/${w.id}/chia`, { branch: 'CN1' })).toMatchObject({ waiting: false, branch: 'CN1', assigned_by_name: 'ql' });
    expect((await xong('ql', `/${w.id}/chia`, { branch: 'CN2', note: 'hết hàng' })).events.at(-1).data).toMatchObject({ from: 'CN1', to: 'CN2' });
    await k.ok(k.goi('tn2', 'POST', `/kiot/don-online/${w.id}/buoc`, { to: 'shipping' }));
    expect(await ma(goi('ql', `/${w.id}/chia`, { branch: 'CN1' }))).toEqual([409, 'ONLINE_STATUS']);
    expect(await ma(goi('bot', '/bot/don', don({ external_ref: `N-${k.RUN}` })))).toEqual([400, 'ONLINE_BRANCH_UNKNOWN']);
    await xong('ql', '/tu-chia', { on: true });
    expect([await bot({ dispatch: true }), await bot({ dispatch: true, branch: 'CN9' })]).toMatchObject([{ waiting: false, branch: 'CN1', assigned_auto: true, assigned_by_name: 'ql' }, { waiting: true, branch: '' }]);
    expect(await xong('ql', '/tu-chia', { on: false })).toMatchObject({ on: false, by_name: 'ql' });
  });

  it('thu tiền thì đơn online hoàn tất, đúng một hoá đơn dù hai máy cùng thu; sai cửa hàng thì từ chối', async () => {
    const o = await bot(), s = await bot({ branch: 'CN2' });
    await k.ok(buoc(o, 'shipping')); await viec(o, '/sua', { patch: { note: 'x' } });
    expect(await ma(thu(s))).toEqual([409, 'ONLINE_BRANCH']);
    const r = await Promise.all([thu(o), thu(o), thu(o)]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409, 409]);
    const hd = r.find((x) => x.statusCode === 201)!.json().data, x = await xem(o);
    expect([x.status, x.sale_id, x.sale_no, x.open_requests, x.requests[0].status]).toEqual(['done', hd.sale_id, hd.sale_no, 0, 'rejected']);
    expect((await pgq('SELECT count(*)::int AS n FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id WHERE s.tenant_id = $1 AND s.doc_ref = $2', [A, hd.sale_id]))[0]!.n).toBe(1);
    expect(await ma(goi('tn', `/${o.id}/huy`, { kind: 'shop', reason: 'nhầm' }))).toEqual([409, 'ONLINE_STATUS']);
  });

  it('huỷ hoá đơn còn chờ chuyển khoản: đơn online về đúng bước trước, thu lại được', async () => {
    const o = await bot(); await k.ok(buoc(o, 'shipping'));
    const hd = await k.ok(thu(o, { payments: [{ method: 'QR', amount: '100000' }], qr_wait: true }));
    expect((await xem(o)).status).toBe('done');
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${hd.sale_id}/huy`, {}));
    expect(await xem(o)).toMatchObject({ status: 'shipping', sale_id: null });
    expect((await thu(o)).statusCode).toBe(201);
  });
});

describe('L2-ONLINE-TAB công tắc Đơn online', () => {
  const doi = (ten: string, on: boolean) => k.goi(ten, 'PUT', '/kiot/cai-dat/ban-hang', { online_orders: on, reason: 'thử công tắc' });
  const dung = async () => [(await k.ok(k.goi('tn', 'GET', '/kiot/cai-dat/ban-hang'))).online_orders, (await k.ok(k.goi('tn', 'GET', '/kiot/cai-dat/cua-hang'))).online_orders];
  it('mặc định bật; tắt thì không nhận đơn mới từ bot lẫn nhân viên, gửi lại đơn đã có vẫn được; thu ngân không đổi được; bật lại thì nhận', async () => {
    const cu = don({ external_ref: `TAT-${k.RUN}`, source: 'fb', branch: 'CN1' }), truoc = (await xong('bot', '/bot/don', cu)).order;
    expect(await dung()).toEqual([true, true]);
    expect((await doi('tn', false)).statusCode).toBe(403);
    await k.ok(doi('chu', false));
    try {
      expect(await dung()).toEqual([false, false]);
      expect(await ma(goi('tn', '', { ...don(), quay: Q }))).toEqual([409, 'ONLINE_OFF']);
      expect(await ma(goi('bot', '/bot/don', { ...cu, external_ref: `TAT2-${k.RUN}` }))).toEqual([409, 'ONLINE_OFF']);
      expect(await xong('bot', '/bot/don', cu)).toMatchObject({ created: false, order: { id: truoc.id } });
      // L2-ONLINE-CON-DO: đang tắt vẫn đếm và xử lý được đơn dở
      const con = async (ten: string) => (await k.ok(k.goi(ten, 'GET', '/kiot/cai-dat/cua-hang'))).online_left as number, n1 = await con('tn'), n2 = await con('tn2');
      expect(n1).toBeGreaterThan(0);
      expect((await ds('open')).rows.map((r: Row) => r.id)).toContain(truoc.id);
      await k.ok(buoc(truoc, 'confirmed')); await k.ok(buoc(truoc, 'shipping'));
      expect(await con('tn')).toBe(n1); // đang giao vẫn là đơn dở
      await k.ok(thu(truoc));
      expect([await con('tn'), await con('tn2')]).toEqual([n1 - 1, n2]); // xong thì hết đếm; chi nhánh khác chỉ đếm đơn của mình
    } finally { await k.ok(doi('chu', true)); }
    expect((await xong('tn', '', { ...don(), quay: Q })).status).toBe('new');
  });
});
