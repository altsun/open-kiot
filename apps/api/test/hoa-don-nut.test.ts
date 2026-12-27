// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:44 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — việc máy chủ cho làm ở từng trạng thái hoá đơn; gửi lại dùng đúng danh sách dòng lần đầu. Nhà cung cấp GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_520_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let Q = '', AO = '';
type Row = Record<string, any>;
type P = ReturnType<typeof import('../src/hoa-don/nha-cung-cap.js').simulatedProvider>;
const VIEC = ['can_issue', 'can_retry', 'can_lookup', 'can_attach', 'can_amend'] as const;
const ban = (qua = false) => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }, ...(qua ? [{ line_key: '2', item_id: AO, qty: '1', is_gift: true, manual_reason: 'Khách quen' }] : [])], payments: [{ method: 'TM', amount: '100000' }] })) as Promise<Row>;
const lam = (s: Row, viec: string, body: object = {}) => k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/${viec}`, body)) as Promise<Row>;
const xem = (s: Row, ten = 'ql') => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don/don/${s.sale_id}`)) as Promise<Row>;
const duoc = async (s: Row, ten = 'ql') => { const x = await xem(s, ten); return [x.state, ...VIEC.filter((v) => x[v])]; };
const chay = (hong: Partial<P> = {}) => HD.issueDue(String(A), () => ({ ...NCC.simulatedProvider(String(A)), ...hong }));
const tuChoi = async (): Promise<never> => { throw new NCC.InvoiceRejected('E1', 'Chưa hợp lệ'); };

beforeAll(async () => {
  k = await khung('kiotnut', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  Q = `NU${k.RUN}`;
  await k.quay(A, Q, `KN${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KN${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
});
afterAll(() => k?.dong());

describe('P5-QUET việc theo trạng thái hoá đơn', () => {
  it('chưa gửi, đang gửi, lỗi phát hành, lỗi gửi thuế, xong: máy chủ cho đúng việc của trạng thái đó; sửa số chỉ dành cho quản lý', async () => {
    const s = await ban();
    expect(await duoc(s)).toEqual(['none', 'can_issue', 'can_attach']);
    await lam(s, 'phat-hanh', { buyer: { name: '' } });
    expect(await duoc(s)).toEqual(['queued']);
    await chay({ issue: tuChoi });
    expect(await duoc(s)).toEqual(['issue_error', 'can_issue', 'can_retry', 'can_lookup', 'can_attach', 'can_amend']);
    await lam(s, 'gui-lai'); await chay({ sendTax: tuChoi });
    expect(await duoc(s)).toEqual(['cqt_error', 'can_retry', 'can_amend']);
    await lam(s, 'gui-lai'); await chay();
    expect([await duoc(s), await duoc(s, 'tn')]).toEqual([['done', 'can_amend'], ['done']]);
  });
  it('gửi lại không nói gì thêm thì dùng đúng dòng và người mua của lần đầu', async () => {
    const s = await ban(true), gui: Row[] = [];
    await lam(s, 'phat-hanh', { buyer: { name: 'Chị Hoa' }, skip: ['2'] });
    await chay({ issue: tuChoi }); await lam(s, 'gui-lai');
    await chay({ issue: async (r) => { gui.push(r); return NCC.simulatedProvider(String(A)).issue(r); } });
    expect(gui.map((r) => [r.buyer.name, r.lines.map((l: Row) => l.line_key)])).toEqual([['Chị Hoa', ['1']]]);
    expect((await xem(s)).lines.map((l: Row) => l.send)).toEqual([true, false]);
  });
  it('nhật ký gửi của một đơn: mới nhất trước, tối đa 20 dòng', async () => {
    const s = await ban();
    await lam(s, 'phat-hanh', { buyer: { name: '' } });
    for (let i = 0; i < 11; i++) { await pgq('UPDATE kiot_einvoice SET next_at = now() WHERE tenant_id = $1', [A]); await chay({ issue: tuChoi }); await lam(s, 'gui-lai'); }
    const { items } = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}/nhat-ky`));
    expect([items.length, items[0].outcome, items[1].outcome]).toEqual([20, 'retry', 'rejected']);
  });
});
