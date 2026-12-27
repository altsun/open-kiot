// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:36 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — hoá đơn điều chỉnh của phiếu trả: chờ hoá đơn gốc, số giảm, gửi đúng một lần. Nhà cung cấp GIẢ LẬP; API và PostgreSQL thử là thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_460_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
let Q = '', AO = '', QUA = '';
type Row = Record<string, any>;
const ban = (qty = '3', them: object[] = []) => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty }, ...them], payments: [{ method: 'TM', amount: String(Number(qty) * 100000) }] })) as Promise<Row>;
const xuat = async (s: Row, chay = true) => { await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { tax_code: '0101243150', name: 'Công ty Mẫu', address: '1 phố Mẫu' } })); if (chay) await HD.issueDue(String(A)); };
const tra = (s: Row, qty: string, line = '1') => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: line, qty }], reason: 'Khách đổi ý', refund_method: 'TM' })) as Promise<Row>;
const xem = (r: Row, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don/tra/${r.return_no}`));
const gui = (r: Row, ten = 'tn') => k.goi(ten, 'POST', `/kiot/hoa-don/tra/${r.return_no}/phat-hanh`, {});
const loi = async (r: ReturnType<typeof gui>) => { const x = await r; return [x.statusCode, x.json().error?.details?.state ?? x.json().error?.details?.code]; };
const noi = (issuer: string) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer, reason: 'thử hoá đơn' }));
const so = async (r: Row) => (await pgq('SELECT g.n, g.request FROM kiot_einvoice_gia_lap g JOIN kiot_einvoice e ON e.txn_id = g.txn_id JOIN kiot_return r ON r.id = e.return_id WHERE g.tenant_id = $1 AND r.return_no = $2', [A, r.return_no])) as { n: number; request: Row }[];

beforeAll(async () => {
  k = await khung('kiotdc', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:tra-hang-hoa-don'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  Q = `DC${k.RUN}`;
  await k.quay(A, Q, `KD${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KD${k.RUN}`, '1000'); QUA = await k.hang('ql', `QUA${k.RUN}`, `KD${k.RUN}`, '1000');
  const id = (await pgq('SELECT id::text FROM kiot_hang_ban WHERE tenant_id = $1 AND item_id = $2', [A, QUA]))[0]!.id;
  await k.ok(k.goi('ql', 'PATCH' as 'PUT', `/kiot/hang-ban/${id}`, { gui_thue: false }));
  await noi('kiot');
});
afterAll(() => k?.dong());

describe('P5-HDDT-DC hoá đơn điều chỉnh', () => {
  it('trả một phần rồi trả nốt: mỗi phiếu một hoá đơn điều chỉnh, giảm đúng tiền hoàn; cộng lại đúng bằng hoá đơn gốc', async () => {
    const s = await ban(); await xuat(s);
    const goc = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}`)), a = await tra(s, '1'), b = await tra(s, '2');
    expect(await xem(a)).toMatchObject({ state: 'none', can_send: true, original: { invoice_no: goc.invoice_no }, buyer: { name: 'Công ty Mẫu' }, reason: 'Khách đổi ý', lines: [{ qty: '1' }], totals: { net: '92593', tax: '7407', gross: '100000' } });
    await k.ok(gui(b)); await k.ok(gui(a)); // gửi ngược thứ tự: số không đổi
    await HD.issueDue(String(A));
    const [xa, xb] = [await xem(a), await xem(b)];
    expect([xa.state, xb.state, xa.invoice_no !== xb.invoice_no]).toEqual(['done', 'done', true]);
    expect((['net', 'tax', 'gross'] as const).map((f) => Number(xa.totals[f]) + Number(xb.totals[f]))).toEqual((['net', 'tax', 'gross'] as const).map((f) => Number(goc.totals[f])));
    const [r] = await so(a);
    expect(r!.request).toMatchObject({ docNo: a.return_no, adjusts: { invoiceNo: goc.invoice_no, invoiceDate: day(0), reason: 'Khách đổi ý' }, gross: '100000.00' });
    expect(await loi(gui(a))).toEqual([409, 'done']);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}`))).invoice_no).toBe(goc.invoice_no); // hoá đơn bán giữ nguyên
  });

  it('hoá đơn gốc chưa xong thì chờ; đơn chưa xuất hoá đơn hoặc trả hàng không gửi thuế thì không điều chỉnh', async () => {
    const chua = await ban('1'), t0 = await tra(chua, '1');
    expect([(await xem(t0)).state, await loi(gui(t0))]).toEqual(['no_original', [409, 'no_original']]);
    const s = await ban('2', [{ line_key: '2', item_id: QUA, qty: '1', is_gift: true, manual_reason: 'Khách quen' }]); await xuat(s, false);
    const t = await tra(s, '1');
    expect([(await xem(t)).state, await loi(gui(t))]).toEqual(['waiting', [409, 'waiting']]);
    await HD.issueDue(String(A));
    expect((await xem(t)).state).toBe('none');
    const z = await tra(s, '1', '2');
    expect([(await xem(z)).state, await loi(gui(z))]).toEqual(['not_required', [409, 'not_required']]);
    await k.ok(gui(t)); await HD.issueDue(String(A));
  });

  it('hai người cùng bấm: một hoá đơn; mất trả lời thì tra lại, không phát hành lần hai; bị từ chối thì gửi lại được', async () => {
    const s = await ban(); await xuat(s);
    const a = await tra(s, '1'), r = await Promise.all([gui(a), gui(a, 'ql')]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    const goc = NCC.simulatedProvider(String(A)), chay = (issue: typeof goc.issue) => HD.issueDue(String(A), () => ({ ...goc, issue }));
    await chay(async (x) => { await goc.issue(x); throw new Error('mất mạng'); });
    expect((await xem(a)).state).toBe('queued');
    await pgq('UPDATE kiot_einvoice SET next_at = now() WHERE tenant_id = $1', [A]);
    await chay(async () => { throw new Error('không được phát hành lần hai'); });
    expect([(await xem(a)).state, (await so(a)).length]).toEqual(['done', 1]);
    const b = await tra(s, '1'); await k.ok(gui(b));
    await chay(async () => { throw new NCC.InvoiceRejected('E1', 'Chưa hợp lệ'); });
    expect(await xem(b)).toMatchObject({ state: 'issue_error', code: 'E1', can_send: true, message: 'Chưa hợp lệ' });
    await k.ok(gui(b)); await HD.issueDue(String(A));
    expect((await xem(b)).state).toBe('done');
    const log = async (no?: string) => (await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}/nhat-ky${no ? `?return_no=${no}` : ''}`))).items.map((x: Row) => x.outcome) as string[];
    expect([(await log(b.return_no)).filter((x) => x === 'retry').length, (await log()).includes('retry')]).toEqual([1, false]); // nhật ký từng tờ riêng
  });

  it('danh sách có phiếu điều chỉnh, tính là chưa gửi khi còn chờ; giao Kế toán phát hành thì Kiot không gửi; người ngoài phạm vi không thấy', async () => {
    const s = await ban(); await xuat(s);
    const a = await tra(s, '1'), ds = (ten: string): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don?from=${day(0)}&to=${day(0)}&q=${s.sale_no}`));
    expect((await ds('tn')).items.map((x: Row) => [x.kind, x.return_no, x.state, x.group]).sort()).toEqual([['adjustment', a.return_no, 'none', 'pending'], ['sale', '', 'done', 'sent']]);
    expect((await ds('tn')).counts).toMatchObject({ sent: 1, pending: 1 });
    await k.ok(gui(a)); await noi('accounting'); await HD.issueDue(String(A));
    expect(await xem(a)).toMatchObject({ state: 'issue_error', code: 'ISSUER_CHANGED', can_send: false });
    expect(await loi(gui(a))).toEqual([409, 'EINVOICE_OFF']);
    expect(await so(a)).toHaveLength(0);
    await noi('kiot');
    expect([(await gui(a, 'tn2')).statusCode, (await gui(a, 'khac')).statusCode, (await ds('tn2')).items]).toEqual([403, 404, []]);
  });
});
