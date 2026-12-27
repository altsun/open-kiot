// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — ghi chú sau khi xuất, nhật ký thay đổi 10 ngày của phiếu chuyển kho, xuất sổ quỹ ra Excel; HTTP thật trên PostgreSQL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 990000 + (Date.now() % 9000), P = '/kiot/chuyen-kho';
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, K1: string, K2: string;
type O = Record<string, unknown>;
const buoc = (ten: string, v: string, ref: string, them: O = {}) => k.goi(ten, 'POST', `${P}/${v}`, { transfer_ref: ref, ...them });
const lap = async (ten: string, them: O = {}) => k.ok(k.goi(ten, 'POST', P, { from_kho: K1, to_kho: K2, mode: 'draft', lines: [{ line_key: 'a', item_id: X, qty: '5' }, { line_key: 'b', item_id: Y, qty: '2' }], ...them }));
const nk = async (ten: string, q = '') => (await k.ok(k.goi(ten, 'GET', `${P}/nhat-ky?chi_nhanh=${ten.startsWith('tn') ? `CN${ten[2]}` : 'CN1'}&${q}`))) as { rows: { transfer_ref: string; title: string; event: string; tone: string; by: string; by_name: string; reason: string; lines: { qty_base: string }[]; detail: string; diff: O[]; direction: string }[]; count: number; retention_days: number };
const cua = async (ten: string, ref: string) => (await nk(ten)).rows.filter((r) => r.transfer_ref === ref);
const ma = async (r: ReturnType<typeof buoc>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`.trim(); };

beforeAll(async () => {
  const q = (branchScope?: string[]) => ({ tenant: A, role: 'kiot_quan_ly' as const, ...(branchScope ? { branchScope } : {}) });
  k = await khung('kiotnk', { ql: q(), ql1: q(['CN1']), ql1b: q(['CN1']), tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, tn3: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN3'] } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2'); await k.quay(A, `C${k.RUN}`, `K3${k.RUN}`, 'CN3');
  X = await k.hang('ql', `X${k.RUN}`, K1, '100'); Y = await k.hang('ql', `Y${k.RUN}`, K1, '100');
});
afterAll(() => k?.dong());

describe('L4-NHAT-KY ghi chú, nhật ký chuyển kho, xuất sổ quỹ', () => {
  it('ghi chú phiếu và từng dòng: sửa được cả khi đã xuất, đã nhận, ở cả hai phía; không đổi tồn, số lượng, không phát sự kiện; người duyệt ghi chú xong vẫn duyệt được', async () => {
    const p = await lap('ql1'), r = p.transfer_ref as string;
    expect(await k.ok(buoc('ql1b', 'ghi-chu', r, { note: 'Giao trước 10 giờ', lines: [{ line_key: 'a', note: 'thùng rách' }] }))).toMatchObject({ version: 2, note: 'Giao trước 10 giờ', lines: [{ note: 'thùng rách', qty_base: '5' }, { note: '' }] });
    await k.ok(buoc('ql1b', 'duyet-xuat', r));
    expect(await k.ok(buoc('tn2', 'ghi-chu', r, { lines: [{ line_key: 'b', note: 'thiếu tem' }] }))).toMatchObject({ version: 4, note: 'Giao trước 10 giờ', lines: [{ note: 'thùng rách' }, { note: 'thiếu tem' }] });
    expect(await k.ok(buoc('tn2', 'ghi-chu', r, { note: 'Giao trước 10 giờ' }))).toMatchObject({ version: 4 }); // không đổi gì thì không ghi
    await k.ok(buoc('tn2', 'nhan', r)); expect(await k.ok(buoc('ql1', 'ghi-chu', r, { note: '' }))).toMatchObject({ version: 6, note: '', status: 'received' });
    expect((await pgq("SELECT type FROM event_outbox WHERE tenant_id = $1 AND subject = $2 ORDER BY seq", [A, r])).map((e) => e.type)).toEqual(['kiot.transfer.shipped', 'kiot.transfer.received']);
    expect((await pgq('SELECT count(*)::int AS n FROM kiot_stock_move WHERE tenant_id = $1 AND source_doc_ref = $2', [A, r]))[0]!.n).toBe(4);
  });

  it('ghi chú: chi nhánh khác 403, bên nhận chưa thấy phiếu nháp, dòng lạ 400, phiếu đã đóng 409; CSDL vẫn không cho đổi số lượng sau khi xuất', async () => {
    const r = (await lap('ql1')).transfer_ref as string;
    for (const ai of ['tn2', 'tn3']) expect((await buoc(ai, 'ghi-chu', r, { note: 'x' })).statusCode, ai).toBe(403);
    expect(await ma(buoc('ql1', 'ghi-chu', r, { lines: [{ line_key: 'z', note: 'x' }] }))).toBe('400 LINE_UNKNOWN');
    await k.ok(buoc('ql1b', 'duyet-xuat', r)); const id = `(SELECT id FROM kiot_chuyen_kho WHERE tenant_id = ${A} AND transfer_ref = '${r}')`;
    await expect(pgq(`UPDATE kiot_chuyen_kho_dong SET qty_base = 1, note = 'lén' WHERE transfer_id = ${id}`)).rejects.toThrow('chỉ sửa dòng');
    await k.ok(buoc('ql1', 'huy', r)); expect(await ma(buoc('ql1', 'ghi-chu', r, { note: 'x' }))).toBe('409 TRANSFER_STATE');
    await expect(pgq(`UPDATE kiot_chuyen_kho_dong SET note = 'lén' WHERE transfer_id = ${id}`)).rejects.toThrow('chỉ sửa dòng');
  });

  it('nhật ký: mới nhất trước, đủ mọi việc kèm người làm, trước → sau, lý do; bên nhận không thấy việc trên phiếu nháp', async () => {
    const r = (await lap('ql1')).transfer_ref as string;
    await k.ok(buoc('ql1', 'sua', r, { version: 1, from_kho: K1, to_kho: K2, note: 'gấp', lines: [{ line_key: 'a', item_id: X, qty: '7' }] }));
    await k.ok(buoc('ql1b', 'duyet-xuat', r)); await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '6' }] }));
    await k.ok(buoc('ql', 'bien-ban', r, { note: 'rơi trên đường', lines: [{ line_key: 'a', qty: '1', cause: 'transit_loss' }] })); await k.ok(buoc('ql', 'bo-nhan', r)); await k.ok(buoc('ql', 'huy', r, { reason: 'lập nhầm' }));
    const g = await cua('ql1', r);
    expect(g.map((x) => [x.title, x.by, x.tone])).toEqual([['Huỷ phiếu', 'user:ql', 'red'], ['Bỏ biên bản cuối', 'user:ql', 'amber'], ['Lập biên bản chênh lệch', 'user:ql', 'amber'], ['Nhận hàng, còn thiếu', 'user:tn2', 'amber'],
      ['Duyệt xuất kho', 'user:ql1b', 'green'], ['Sửa phiếu nháp', 'user:ql1', 'amber'], ['Lập phiếu nháp', 'user:ql1', 'blue']]);
    expect([g[0]!.detail, g[2]!.detail, g[5]!.detail]).toEqual(['1 dòng hàng · Lý do: lập nhầm', '1 dòng hàng · Lý do: rơi trên đường', 'Đổi ghi chú phiếu · Đổi SL 1 dòng · Bỏ 1 dòng · 1 dòng hàng']);
    expect(g[5]!.diff).toEqual([{ k: 'note', sku: '', from: '', to: 'gấp' }, { k: 'qty', sku: `X${k.RUN}`, from: '5', to: '7' }, { k: 'remove', sku: `Y${k.RUN}`, from: '2', to: '' }]);
    expect(g.map((x) => x.reason)).toEqual(['lập nhầm', '', 'rơi trên đường', '', '', '', '']); expect(g[0]!.lines).toEqual([{ sku: `X${k.RUN}`, name: `Hàng X${k.RUN}`, unit: 'Chai', qty_base: '7' }]); expect(g[6]!.lines.map((l) => l.qty_base)).toEqual(['5', '2']);
    expect(g[0]!.by_name).toBe('user:ql'); // tài khoản thử không có trong bảng người dùng thì giữ mã
    const [u] = await pgq("INSERT INTO users (tenant_id, email, full_name, password_hash, role) VALUES ($1, $2, 'Chị Ngọc', 'x', 'kiot_quan_ly') RETURNING id::text AS id", [A, `ngoc${k.RUN}@vi-du.test`]);
    await pgq('UPDATE document_versions SET created_by = $3 WHERE tenant_id = $1 AND doc_ref = $2 AND version = 1', [A, r, `user:${u!.id}`], true);
    expect((await cua('ql1', r)).at(-1)).toMatchObject({ by_name: 'Chị Ngọc', title: 'Lập phiếu nháp' });
    const n = await cua('tn2', r); expect(n.map((x) => x.event)).toEqual(['cancelled', 'unsettled', 'settled', 'received_short', 'shipped']); expect(new Set(n.map((x) => x.direction))).toEqual(new Set(['in']));
    const h = (await lap('ql1')).transfer_ref as string; await k.ok(buoc('ql1', 'huy', h)); expect(await cua('tn2', h)).toEqual([]); expect((await cua('ql1', h)).length).toBe(2);
    expect((await nk('tn3')).rows).toEqual([]); expect((await k.goi('tn3', 'GET', `${P}/nhat-ky?chi_nhanh=CN1`)).statusCode).toBe(403);
  });

  it('nhật ký chỉ giữ 10 ngày và theo số dòng xin', async () => {
    const r = (await lap('ql1')).transfer_ref as string; for (let i = 0; i < 20; i++) await k.ok(buoc('ql1', 'ghi-chu', r, { note: `lần ${i}` }));
    expect((await cua('ql1', r)).length).toBe(21); const it20 = await nk('ql1', 'limit=20'); expect([it20.count, it20.retention_days, it20.rows[0]!.diff[0]!.to]).toEqual([20, 10, 'lần 19']);
    await pgq("UPDATE document_versions SET created_at = now() - interval '10 days 1 minute' WHERE tenant_id = $1 AND doc_ref = $2 AND version <= 15", [A, r], true);
    await pgq("UPDATE document_versions SET created_at = now() - interval '9 days 23 hours' WHERE tenant_id = $1 AND doc_ref = $2 AND version = 16", [A, r], true);
    expect((await cua('ql1', r)).length).toBe(6); expect((await k.goi('ql1', 'GET', `${P}/nhat-ky?chi_nhanh=CN1&limit=19`)).statusCode).toBe(400);
  });

  it('xuất sổ quỹ ra Excel: ba bảng khớp số trên màn, chữ người dùng gõ không thành thẻ HTML hay công thức', async () => {
    const ghi = (ten: string, entry_type: string, amount: string, note: string, entry_date = day(0)) => k.ok(k.goi(ten, 'POST', '/kiot/quy/khoan', { entry_type, amount, note, entry_date, chi_nhanh: 'CN1' }));
    await ghi('ql1', 'company_float', '1500000', '=HYPERLINK("http://x")', day(-1)); await ghi('ql1', 'other_out', '200000', '<b>mua đá</b>');
    const f = await k.ok(k.goi('ql1', 'GET', `/kiot/quy/xuat-excel?chi_nhanh=CN1&from=${day(-6)}&to=${day(0)}`)), vn = (d: string) => d.split('-').reverse().join('/'), dong = (s: string) => [...s.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((x) => x[1]));
    expect(f).toMatchObject({ content_type: 'application/vnd.ms-excel; charset=utf-8', filename: `so-quy-kiotnk-test-${A}-cn1-${day(-6).replaceAll('-', '')}-${day(0).replaceAll('-', '')}.xls` });
    const c = f.content as string, [b1, b2, b3] = c.split('<h4>').slice(1);
    expect(c).toContain(`Kỳ: ${vn(day(-6))} đến ${vn(day(0))}`); expect(c).toContain('Tiền mặt đang giữ trong két: 1.300.000đ'); expect(c).toContain('Xuất lúc');
    expect(dong(b1!)).toEqual([['Ngày', 'Tồn đầu ngày', 'Doanh thu tiền mặt', 'Thu tiền thủ công', 'Hoàn tiền khách', 'Nộp tiền ngân hàng', 'Chi tiền thủ công', 'Tồn cuối ngày'], [vn(day(0)), '1.500.000', '0', '0', '0', '0', '200.000', '1.300.000'], [vn(day(-1)), '0', '0', '1.500.000', '0', '0', '0', '1.500.000']]);
    expect(dong(b2!).slice(1).map((r) => r.slice(2, 6))).toEqual([['Chi khác', '', '200.000', '&#60;b&#62;mua đá&#60;/b&#62;'], ['Công ty cấp quỹ', '1.500.000', '', '=HYPERLINK(&#34;http://x&#34;)']]);
    expect(b2).toContain(`mso-number-format:'\\@'">=HYPERLINK`); expect(dong(b3!)).toEqual([['Mã phiếu', 'Ngày', 'Số tiền', 'Diễn giải']]);
    expect((await k.goi('tn2', 'GET', '/kiot/quy/xuat-excel?chi_nhanh=CN1')).statusCode).toBe(403);
  });
});
