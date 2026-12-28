// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:19 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — báo đơn vào nhóm Zalo của kế toán. Đầu Zalo và nhà cung cấp hoá đơn đều GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_820_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js'), ZG: typeof import('../src/bao-zalo/gui.js'), Z: typeof import('../src/bao-zalo/nha-cung-cap.js');
let Q = '', Q2 = '', AO = '', KZ = '', SUA = '';
type Row = Record<string, any>;
type Tin = { group: string; text: string; ref: string };
const gio: Tin[] = [];
const nhan = (hong?: () => Promise<void>) => () => ({ simulated: true, send: async (m: Tin) => { await hong?.(); gio.push(m); } });
const T = () => String(A);
const ban = async (quay = Q, lines: object[] = [{ line_key: '1', item_id: AO, qty: '1' }], tien = '100000') => await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay, lines, payments: [{ method: 'TM', amount: tien }] })) as Row;
const phatHanh = (id: string, them: object = {}) => k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${id}/phat-hanh`, { buyer: { name: '' }, ...them }));
const nhom = (branch: string, group: string, ai = 'ql') => k.goi(ai, 'PUT', '/kiot/cai-dat/bao-zalo', { branch, group });
const tinCua = (id: string) => pgq('SELECT m.tax_state, m.state, m.message FROM kiot_zalo_tin m JOIN kiot_einvoice e ON e.id = m.einvoice_id JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1 ORDER BY m.id', [id]);

beforeAll(async () => {
  k = await khung('kiotzalo', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js'); ZG = await import('../src/bao-zalo/gui.js'); Z = await import('../src/bao-zalo/nha-cung-cap.js');
  Q = `ZL${k.RUN}`; Q2 = `ZM${k.RUN}`;
  await k.quay(A, Q, `KH${k.RUN}`, 'CN1'); await k.quay(A, Q2, `KH${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '1000'); KZ = await k.hang('ql', `KZ${k.RUN}Z`, `KH${k.RUN}`, '1000'); SUA = await k.hang('ql', `SU${k.RUN}`, `KH${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PATCH' as 'PUT', `/kiot/hang-ban/${(await pgq('SELECT id::text FROM kiot_hang_ban WHERE tenant_id = $1 AND item_id = $2', [A, KZ]))[0]!.id}`, { gui_thue: false }));
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử báo Zalo' }));
});
beforeEach(() => { gio.length = 0; });
afterAll(() => k?.dong());

it('chưa chọn nhóm: phát hành bình thường, không ghi tin nào; thu ngân không đổi được nhóm; mã nhóm lạ bị từ chối', async () => {
  const s = await ban();
  await phatHanh(s.sale_id); await HD.issueDue(T());
  expect([await tinCua(s.sale_id), await ZG.sendDue(T(), nhan())]).toEqual([[], 0]);
  expect((await nhom('CN1', 'G1', 'tn')).statusCode).toBe(403);
  expect((await nhom('CN1', 'nhóm kế toán')).json().error.details.code).toBe('GROUP_INVALID');
  expect((await nhom('KHONG-CO', 'G1')).statusCode).toBe(404);
});

it('gửi thuế xong thì báo một tin vào nhóm của chi nhánh, số hoá đơn đọc từ sổ; chi nhánh chưa chọn nhóm thì không', async () => {
  await k.ok(nhom('CN1', 'G1'));
  const s = await ban(), khac = await ban(Q2);
  await phatHanh(s.sale_id); await phatHanh(khac.sale_id);
  expect(await tinCua(s.sale_id)).toEqual([]); // chưa ngã ngũ
  await HD.issueDue(T());
  expect([await ZG.sendDue(T(), nhan()), await ZG.sendDue(T(), nhan())]).toEqual([1, 0]);
  expect([gio.length, gio[0]!.group, (await tinCua(khac.sale_id)).length]).toEqual([1, 'G1', 0]);
  const no = (await pgq('SELECT e.invoice_no FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1', [s.sale_id]))[0]!.invoice_no;
  expect(gio[0]!.text).toContain(`Đơn ${s.sale_no} · quầy ${Q}`);
  expect(gio[0]!.text).toContain(`Tổng: 100.000\nHoá đơn: ${no} đã gửi cơ quan thuế`);
  const cd = await k.ok(k.goi('ql', 'GET', '/kiot/cai-dat/bao-zalo')) as Row;
  expect([cd.link, cd.items]).toMatchObject(['simulated', [{ branch: 'CN1', group: 'G1', last: { sale_no: s.sale_no, state: 'sent' } }, { branch: 'CN2', group: '', last: null }]]);
});

it('nhà cung cấp từ chối thì vẫn báo, kèm lý do; gửi lại thành công trong hai ngày không báo thêm, quá hai ngày thì báo lại', async () => {
  const s = await ban();
  await phatHanh(s.sale_id);
  await HD.issueDue(T(), () => ({ ...NCC.simulatedProvider(T()), issue: async () => { throw new NCC.InvoiceRejected('X', 'Người mua sai'); } }));
  await ZG.sendDue(T(), nhan());
  expect(gio.map((g) => g.text.split('\n').at(-1))).toEqual(['Hoá đơn: CHƯA ĐƯỢC — Người mua sai']);
  const lai = async () => { await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/gui-lai`, {})); await HD.issueDue(T()); };
  await pgq("UPDATE kiot_zalo_tin SET queued_at = now() - interval '47 hours' WHERE tenant_id = $1", [A]);
  const hong = () => ({ ...NCC.simulatedProvider(T()), issue: async () => { throw new NCC.InvoiceRejected('X', 'Vẫn sai'); } });
  await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/gui-lai`, {})); await HD.issueDue(T(), hong);
  expect(await ZG.sendDue(T(), nhan())).toBe(0);
  await pgq("UPDATE kiot_zalo_tin SET queued_at = now() - interval '49 hours' WHERE tenant_id = $1", [A]);
  await lai();
  expect([await ZG.sendDue(T(), nhan()), gio.length]).toEqual([1, 2]);
  expect(gio[1]!.text).toContain('đã gửi cơ quan thuế');
});

it('đơn không còn dòng phải khai: báo ngay, không phát hành; bấm lại không báo thêm', async () => {
  const s = await ban(Q, [{ line_key: '1', item_id: KZ, qty: '2' }], '200000');
  await phatHanh(s.sale_id); await phatHanh(s.sale_id);
  expect([await HD.issueDue(T()), await ZG.sendDue(T(), nhan()), await tinCua(s.sale_id)]).toEqual([0, 1, [{ tax_state: 'no_tax', state: 'sent', message: '' }]]);
  expect(gio[0]!.text.split('\n').slice(-2)).toEqual(['Tổng: 200.000', 'Hoá đơn: không có dòng phải khai']);
});

it('tin gồm cả bill Z: hàng dưới 24 tháng có nhãn, từng dòng bill Z ghi vì sao nằm ở đó', async () => {
  const qua = (key: string, item_id: string) => ({ line_key: key, item_id, qty: '1', is_gift: true, manual_reason: 'Khách quen', bill_z: true }), mua = (item_id: string) => ({ line_key: '1', item_id, qty: '1' });
  const bao = async (item_id: string) => { const s = await ban(Q, [mua(item_id), qua('2', KZ), qua('3', AO)]); await phatHanh(s.sale_id, { confirm_under24: true }); await HD.issueDue(T()); await ZG.sendDue(T(), nhan()); return [s, gio.at(-1)!.text.split('\n').slice(3, 7)] as const; };
  const [a, thuong] = await bao(AO), chai = (m: string) => `- Hàng ${m}${k.RUN}`;
  expect(thuong).toEqual([`${chai('AO')} x1 Chai: 100.000`, `Bill ${a.sale_no}Z:`, `- Hàng KZ${k.RUN}Z x1 Chai: 0 [hàng không khai thuế]`, `${chai('AO')} x1 Chai: 0 [chuyển tay]`]);
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hang-duoi-24', { add: [`SU${k.RUN}`] }));
  const [, sua] = await bao(SUA);
  expect([sua[0], sua[3]]).toEqual([`${chai('SU')} x1 Chai: 100.000 [dưới 24 tháng]`, `${chai('AO')} x1 Chai: 0 [quà của hàng dưới 24 tháng]`]);
});

it('Zalo hỏng không chặn hoá đơn: từ chối thì ghi lỗi, treo thì chưa rõ và không tự gửi lại; bỏ nhóm giữa chừng thì không gửi', async () => {
  const lam = async () => { const s = await ban(); await phatHanh(s.sale_id); await HD.issueDue(T()); return s.sale_id as string; };
  const a = await lam();
  await ZG.sendDue(T(), nhan(async () => { throw new Z.ZaloRejected('Nhóm đã xoá'); }));
  expect(await tinCua(a)).toEqual([{ tax_state: 'sent', state: 'failed', message: 'Nhóm đã xoá' }]);
  const b = await lam();
  expect(await ZG.sendDue(T(), nhan(() => new Promise<void>(() => undefined)), 100)).toBe(1);
  expect([(await tinCua(b))[0]!.state, await ZG.sendDue(T(), nhan())]).toEqual(['unknown', 0]);
  const c = await lam();
  await pgq("UPDATE kiot_zalo_tin SET state = 'sending', started_at = now() - interval '5 minutes' WHERE tenant_id = $1 AND state = 'queued'", [A]);
  expect([await ZG.sendDue(T(), nhan()), (await tinCua(c))[0]!.state]).toEqual([0, 'unknown']);
  const d = await lam();
  await k.ok(nhom('CN1', ''));
  await ZG.sendDue(T(), nhan());
  expect([(await tinCua(d))[0]!.state, gio]).toEqual(['failed', []]);
  expect((await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${d}`)) as Row).state).toBe('done');
});
