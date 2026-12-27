// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:18 PM Johnny Chu - Chu Hoàng Anh] L2-DL — số liệu đọc cho màn Đơn hàng, Hoàn hàng, Ca: tổng theo bộ lọc, khách và tên hàng của phiếu trả, chi tiết phiếu, tên người mở ca. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_090_000 + (Date.now() % 9000), B = A + 10000, NAY = day(0);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q2 = '', AO = '', MU = '';
type Row = Record<string, any>;
const ban = (lines: [string, string, object?][], tien: string, them: object = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: lines.map(([item_id, qty, x], i) => ({ line_key: String(i + 1), item_id, qty, ...x })), payments: [{ method: 'TM', amount: tien }], ...them }));
const tra = (s: Row, lines: [string, string][], them: object = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'Khách đổi ý', lines: lines.map(([line_key, qty]) => ({ line_key, qty })), ...them }));
const phieu = (them = '', ten = 'ql'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/tra-hang?from=${NAY}&to=${NAY}${them}`));
const don = (them = ''): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ban-hang?quay=${Q}${them}`));

beforeAll(async () => {
  k = await khung('kiotdl', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `DL${k.RUN}`; Q2 = `DM${k.RUN}`;
  await k.quay(A, Q, `KD${k.RUN}`, 'CN1');
  await k.quay(A, Q2, `KD${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, `KD${k.RUN}`, '1000');
  MU = await k.hang('ql', `MU${k.RUN}`, `KD${k.RUN}`, '1000');
});
afterAll(() => k?.dong());

describe('L2-DL phiếu trả', () => {
  let r1: Row, r2: Row, s1: Row;
  it('danh sách có khách, SĐT, tên hàng, người lập; lọc theo quầy, mã, tên, SĐT; tổng theo bộ lọc', async () => {
    s1 = await ban([[AO, '2'], [MU, '1']], '300000', { partner_name: 'Chị Lan', partner_phone: '0944000001' });
    r1 = await tra(s1, [['2', '1'], ['1', '1']], { note: 'còn tem' });
    r2 = await tra(await ban([[AO, '3']], '300000'), [['1', '3']]);
    const l = await phieu();
    expect([l.count, l.total, l.items.map((x: Row) => x.return_no)]).toEqual([2, '500000', [r2.return_no, r1.return_no]]);
    expect(l.items[1]).toMatchObject({ return_id: r1.return_id, sale_id: s1.sale_id, sale_no: s1.sale_no, quay: Q, partner_code: '0944000001', partner_name: 'Chị Lan', partner_phone: '0944000001', created_by_name: 'ql', total: '200000',
      items: '2', item_count: 2, refund_method: 'TM', reason: 'Khách đổi ý', late: false });
    expect([...l.items[1].item_names].sort()).toEqual([`Hàng AO${k.RUN}`, `Hàng MU${k.RUN}`]);
    for (const [q, want] of [[r2.return_no, [r2.return_no]], [s1.sale_no, [r1.return_no]], ['chị', [r1.return_no]], ['0944', [r1.return_no]], ['%', []]] as const) {
      const f = await phieu(`&q=${encodeURIComponent(q)}`);
      expect([f.items.map((x: Row) => x.return_no), f.count]).toEqual([want, want.length]);
    }
    expect([(await phieu(`&quay=${Q}`)).count, (await phieu(`&quay=${Q2}`)).count]).toEqual([2, 0]);
  });

  it('chi tiết: từng dòng đúng tiền của phiếu lúc lập, đơn gốc, ghi chú; phiếu của lần đổi hàng chỉ ra đơn mới', async () => {
    const d = await k.ok(k.goi('tn', 'GET', `/kiot/tra-hang/phieu/${r1.return_no}`));
    expect(d).toMatchObject({ return_no: r1.return_no, sale_no: s1.sale_no, sale_quay: Q, partner_name: 'Chị Lan', before_tax: r1.before_tax, tax: r1.tax, total: r1.total, note: 'còn tem', approval_note: '', exchange_sale_no: '' });
    const bo = (x: Row) => ({ line_key: x.line_key, item_id: x.item_id, qty: x.qty, refund: x.refund, net: x.net, tax: x.tax, is_gift: x.is_gift });
    expect(d.lines.map(bo)).toEqual(r1.lines.map(bo));
    expect(d.lines.find((x: Row) => x.item_id === AO)).toMatchObject({ sku: `AO${k.RUN}`, name: `Hàng AO${k.RUN}`, qty: '1', refund: '100000' });
    const goc = await ban([[AO, '1']], '100000');
    const x = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { return: { sale_no: goc.sale_no, reason: 'Đổi mũ', lines: [{ line_key: '1', qty: '1' }] }, quay: Q, order: { lines: [{ line_key: '1', item_id: MU, qty: '2' }], payments: [{ method: 'TM', amount: '100000' }] } }));
    const doi = (await phieu(`&q=${goc.sale_no}`)).items[0];
    expect((await k.ok(k.goi('ql', 'GET', `/kiot/tra-hang/phieu/${doi.return_no}`))).exchange_sale_no).toBe(x.sale.sale_no);
  });

  it('chi nhánh khác, người không đứng quầy, cửa hàng khác: không thấy ở danh sách, mở thẳng thì 404', async () => {
    const mo = async (ten: string) => (await k.goi(ten, 'GET', `/kiot/tra-hang/phieu/${r1.return_no}`)).statusCode;
    expect([(await phieu('', 'tn')).count > 0, await mo('tn')]).toEqual([true, 200]);
    for (const ten of ['tn2', 'khac']) expect([(await phieu('', ten)).count, (await phieu('', ten)).total, await mo(ten)]).toEqual([0, '0', 404]);
    await pgq("INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, 'user:nguoi-khac', 'test')", [A, Q]);
    expect([(await phieu('', 'tn')).count, await mo('tn')]).toEqual([0, 404]);
    await pgq('DELETE FROM kiot_quay_nguoi WHERE tenant_id = $1 AND quay = $2', [A, Q], true);
    expect(await mo('tn')).toBe(200);
  });
});

describe('L2-DL đơn hàng và ca', () => {
  it('tổng đơn theo cả bộ lọc, không theo trang; tiền không cộng đơn chờ và đơn huỷ', async () => {
    const truoc = await don();
    const cho = await ban([[AO, '1']], '100000', { payments: [{ method: 'QR', amount: '100000' }], qr_wait: true, partner_name: 'Cô Ba', partner_phone: '0944000002' });
    await ban([[AO, '4']], '400000', { partner_name: 'Cô Ba', partner_phone: '0944000002' });
    const sau = await don('&limit=1');
    expect([sau.items.length, sau.total, Number(sau.sum_total) - Number(truoc.sum_total)]).toEqual([1, truoc.total + 2, 400000]);
    const trang2 = await don(`&limit=1&cursor=${sau.next_cursor}`);
    expect([trang2.items[0].sale_no, trang2.total, trang2.sum_total]).toEqual([cho.sale_no, sau.total, sau.sum_total]);
    expect(await don('&q=0944000002')).toMatchObject({ total: 2, sum_total: '400000' });
    expect(await don('&status=awaiting_payment')).toMatchObject({ total: 1, sum_total: '0' });
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {}));
    expect(await don()).toMatchObject({ total: sau.total, sum_total: sau.sum_total });
  });

  it('ca hiện tên người mở, biên bản có tên người chốt; thu ngân đọc được cài đặt bắt buộc mở ca', async () => {
    const doc = async () => (await k.ok(k.goi('tn', 'GET', '/kiot/cai-dat/ban-hang'))).require_shift;
    expect(await doc()).toBe(false);
    await k.ok(k.goi('ql', 'PUT', '/kiot/ca/bat-buoc', { require_shift: true, reason: 'bắt mở ca' }));
    expect(await doc()).toBe(true);
    const c = await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q, opening_cash: '0' }));
    expect([c.opened_by_name, (await k.ok(k.goi('ql', 'GET', `/kiot/ca?quay=${Q}`))).opened_by_name]).toEqual(['tn', 'tn']);
    expect(await k.ok(k.goi('ql', 'POST', '/kiot/ca/chot', { ca_id: c.ca_id, counted_cash: '0' }))).toMatchObject({ opened_by_name: 'tn', closed_by_name: 'ql' });
  });
});
