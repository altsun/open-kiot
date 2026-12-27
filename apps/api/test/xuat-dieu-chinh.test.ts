// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:19 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — phiếu xuất điều chỉnh qua HTTP thật trên PostgreSQL. Kỳ vọng theo open-pos@104b3075 class-tgs-pos-ajax-adjustment-export.php và open-ketoan BH06 (cộng theo mã rồi mới so tồn).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_000_000 + (Date.now() % 9000), B = A + 10_000, P = '/kiot/xuat-dieu-chinh';
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, K1: string, K2: string, KQ: string, W: string;
type O = Record<string, unknown>;
interface Phieu { issue_ref: string; issue_no: string; version: number; status: string; lines: O[] }
const dong = (...ls: [string, string, string?][]) => ls.map(([item_id, qty, unit], i) => ({ line_key: `d${i + 1}`, item_id, qty, ...(unit ? { unit } : {}) }));
const lap = (ten: string, lines: O[], them: O = {}, idem?: string) => k.goi(ten, 'POST', P, { lines, ...them }, idem);
const huy = (ten: string, p: Phieu, reason = 'lập nhầm') => k.goi(ten, 'POST', `${P}/huy`, { issue_ref: p.issue_ref, reason });
const ds = async (ten: string, q = '') => (await k.ok(k.goi(ten, 'GET', `${P}?${q}`))) as { total: number; page: number; pages: number; rows: (O & Phieu)[] };
const ma = async (r: ReturnType<typeof lap>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`.trim(); };
const ton = async (kho: string, item: string) => Number((await pgq('SELECT qty_base FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, item]))[0]?.qty_base ?? 0);
const so = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_xuat_dc WHERE tenant_id = $1', [A]))[0]!.n;
/** Số dư mọi kho luôn bằng tổng sổ kho. */
const khop = async () => expect(await pgq(`SELECT b.item_id FROM kiot_stock_balance b LEFT JOIN (SELECT kho, item_id, sum(qty_base) AS q FROM kiot_stock_move WHERE tenant_id = $1 GROUP BY 1, 2) m USING (kho, item_id)
  WHERE b.tenant_id = $1 AND b.qty_base <> coalesce(m.q, 0)`, [A])).toEqual([]);

beforeAll(async () => {
  const q = (branchScope?: string[], tenant = A) => ({ tenant, role: 'kiot_quan_ly' as const, ...(branchScope ? { branchScope } : {}) }), n = (cn: string, them: O = {}) => ({ tenant: A, role: 'kiot_thu_ngan' as const, branchScope: [cn], ...them });
  k = await khung('kiotxdc', { ql: q(), ql1: q(['CN1']), ql2: q(['CN2']), tn1: n('CN1'), tn2: n('CN2'), x: n('CN1', { bo: ['kiot:xuat-dc-xem', 'kiot:xuat-dc-lap'] }), la: q(undefined, B) });
  [K1, K2, KQ, W] = [`K1${k.RUN}`, `K2${k.RUN}`, `KQ${k.RUN}`, `KT${k.RUN}`];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `Q${k.RUN}`, KQ, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2'); await k.quay(B, `L${k.RUN}`, K1, 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, K1, '100', [{ unit: 'Thùng', ratio: 24 }]); Y = await k.hang('ql', `Y${k.RUN}`, K1, '10');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: W, lines: [{ item_id: X, counted: '50' }] }));
});
afterAll(() => k?.dong());

describe('L4-XUAT-DC phiếu xuất điều chỉnh', () => {
  it('bối cảnh: mã xem trước, tên cửa hàng, kho bán của chi nhánh, đủ lý do bắt đầu từ XSD1', async () => {
    const c = await k.ok(k.goi('tn1', 'GET', `${P}/boi-canh`));
    expect(c).toMatchObject({ shop_name: `kiotxdc-test-${A}`, chi_nhanh: 'CN1', kho: K1, code_preview: 'Tự cấp khi lưu' });
    expect([c.reasons.length, c.reasons[0].code, c.reasons.find((r: O) => r.code === 'XTA1.2').label]).toEqual([19, 'XSD1', 'Xuất tặng (XTA1.2)']);
  });

  it('tìm hàng: theo mã hoặc tên, kèm ĐVT quy đổi và tồn kho bán; hàng ngừng dùng không có; ô tìm trống vẫn ra danh sách', async () => {
    const r = await k.ok(k.goi('tn1', 'GET', `${P}/hang?q=X${k.RUN}`));
    expect(r).toEqual({ kho: K1, rows: [{ item_id: X, sku: `X${k.RUN}`, name: `Hàng X${k.RUN}`, unit: 'Chai', qty: '100', units: [{ unit: 'Chai', ratio: '1' }, expect.objectContaining({ unit: 'Thùng' })] }] });
    const N = await k.hang('ql', `N${k.RUN}`, K1, '0'); await pgq("UPDATE cc_items SET status = 'retired', retired_at = now() WHERE tenant_id = $1 AND id = $2", [A, N], true);
    expect((await k.ok(k.goi('tn1', 'GET', `${P}/hang`))).rows.map((x: O) => x.item_id).sort()).toEqual([X, Y].sort()); expect(await ma(lap('tn1', dong([N, '1'])))).toBe('400 ITEM_UNKNOWN');
  });

  it('mặt hàng tắt Cho xuất điều chỉnh: không ra ở ô tìm, gửi thẳng vẫn bị chặn cả phiếu, tồn không đổi; màn bán vẫn tìm thấy; bật lại thì xuất được', async () => {
    const V = await k.hang('ql', `V${k.RUN}`, K1, '9'), dat = (b: boolean) => pgq('UPDATE kiot_hang_ban SET cho_xuat_dc = $3 WHERE tenant_id = $1 AND item_id = $2', [A, V, b], true), tim = async (p: string) => JSON.stringify(await k.ok(k.goi('tn1', 'GET', p))).includes(V);
    await dat(false); const n = await so();
    expect([await tim(`${P}/hang?q=V${k.RUN}`), await tim(`/kiot/ban-hang/hang?quay=A${k.RUN}&q=V${k.RUN}`)]).toEqual([false, true]);
    expect(await ma(lap('ql1', dong([X, '1'], [V, '1'])))).toBe('400 ITEM_NOT_ISSUABLE'); expect([await ton(K1, V), await so()]).toEqual([9, n]);
    await dat(true); expect(await tim(`${P}/hang?q=V${k.RUN}`)).toBe(true); await huy('ql1', await k.ok(lap('ql1', dong([V, '1'])), 201));
  });

  it('lập: trừ tồn ngay theo ĐVT nhỏ nhất, lý do mặc định XSD1, dòng số 0 bỏ qua; gửi lại cùng khoá không trừ hai lần; một sự kiện mang lý do, không số tiền', async () => {
    const than = [...dong([X, '2', 'Thùng'], [Y, '1.5'], [Y, '0'])], a = await k.ok(lap('tn1', than, { note: 'dùng ở quầy' }, `xdc-${k.RUN}`)) as Phieu, b = await k.ok(lap('tn1', than, { note: 'dùng ở quầy' }, `xdc-${k.RUN}`)) as Phieu;
    expect(b.issue_ref).toBe(a.issue_ref); expect(a).toMatchObject({ version: 1, status: 'approved', status_label: 'Đã duyệt', reason_code: 'XSD1', reason_label: 'Xuất sử dụng vật tư / hàng hoá cho bộ phận bán hàng', kho: K1, chi_nhanh: 'CN1', doc_date: day(0), note: 'dùng ở quầy', created_by_name: 'tn1' });
    expect(a.issue_no).toMatch(/^XDC/);
    expect(a.lines).toEqual([expect.objectContaining({ line_key: 'd1', unit: 'Thùng', unit_ratio: '24', unit_qty: '2', base_unit: 'Chai', qty_base: '48', stock_at: '100' }), expect.objectContaining({ line_key: 'd2', unit: 'Chai', qty_base: '1.5', stock_at: '10' })]);
    expect([await ton(K1, X), await ton(K1, Y)]).toEqual([52, 8.5]); await khop();
    const ev = await pgq('SELECT type, data FROM event_outbox WHERE tenant_id = $1 AND subject = $2', [A, a.issue_ref]);
    expect(ev).toEqual([{ type: 'kiot.stock-issue.posted', data: expect.objectContaining({ reason_code: 'XSD1', kho: K1, ledger: expect.stringMatching(/^(post|hold)$/), lines: [{ line_key: 'd1', item_id: X, sku: `X${k.RUN}`, unit: 'Chai', qty_base: '48' }, expect.objectContaining({ qty_base: '1.5' })] }) }]);
    expect(JSON.stringify(ev)).not.toMatch(/price|cost|amount|gia_von/);
  });

  it('vượt tồn chặn cả phiếu: cộng mọi dòng cùng mã, quy từ ĐVT lớn; chặn cả khi cửa hàng cho bán âm; sáu người cùng xuất không âm', async () => {
    const n = await so();
    for (const l of [dong([X, '30'], [X, '1', 'Thùng']), dong([X, '3', 'Thùng']), dong([Y, '1'], [X, '53'])]) expect(await ma(lap('tn1', l))).toBe('409 STOCK_INSUFFICIENT');
    expect((await lap('tn1', dong([X, '1'], [X, '3', 'Thùng']))).json().error).toMatchObject({ message: expect.stringContaining(`X${k.RUN} chỉ còn 52, không đủ để xuất 73`), details: { item_id: X, available: '52', need: '73' } });
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/chinh-sach-ton', { value: 'allow_negative', reason: 'thử' }));
    expect(await ma(lap('tn1', dong([X, '53'])))).toBe('409 STOCK_INSUFFICIENT'); expect([await so(), await ton(K1, X), await ton(K1, Y)]).toEqual([n, 52, 8.5]);
    const r = await Promise.all(Array.from({ length: 6 }, () => lap('tn1', dong([X, '10']))));
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 201, 201, 201, 201, 409]); expect(r.flatMap((x) => x.json().data?.lines?.[0].stock_at ?? []).sort()).toEqual(['12', '22', '32', '42', '52']); expect(await ton(K1, X)).toBe(2); await khop();
  });

  it('phiếu sai: không dòng hợp lệ, trùng khoá dòng, ĐVT lạ, lẻ quá 4 số khi quy đổi, lý do lạ, kho chi nhánh khác, kho tổng ⇒ 400, không ghi gì', async () => {
    const n = await so(), t = await ton(K1, Y);
    expect([await ma(lap('tn1', [])), await ma(lap('tn1', dong([Y, '0']))), await ma(lap('tn1', [...dong([Y, '1']), ...dong([X, '1'])])), await ma(lap('tn1', dong([Y, '1', 'Lốc'])))]).toEqual(['400 NO_LINES', '400 NO_LINES', '400 LINE_DUPLICATE', '400 UNIT_UNKNOWN']);
    expect((await lap('tn1', dong([Y, '1']), { reason_code: 'LA' })).statusCode).toBe(400); expect(await ma(lap('ql', dong([Y, '1']), { chi_nhanh: 'CN1', kho: K2 }))).toBe('400 KHO_BRANCH_MISMATCH');
    expect(await ma(lap('ql', dong([X, '1']), { chi_nhanh: 'CN1', kho: W }))).toBe('400 KHO_BRANCH_MISMATCH'); expect(await ma(lap('ql', dong([Y, '1'])))).toBe('400 BRANCH_REQUIRED');
    expect([await so(), await ton(K1, Y)]).toEqual([n, t]);
  });

  it('quyền và phạm vi: không quyền 403; chi nhánh khác không lập, không xem, không huỷ; thu ngân không huỷ; cửa hàng khác không thấy', async () => {
    const p = await k.ok(lap('tn1', dong([Y, '1']))) as Phieu, mo = (ten: string) => k.goi(ten, 'GET', `${P}/phieu/${p.issue_ref}`);
    expect([(await lap('x', dong([Y, '1']))).statusCode, (await k.goi('x', 'GET', P)).statusCode, (await lap('tn2', dong([Y, '1']), { chi_nhanh: 'CN1' })).statusCode, (await k.goi('tn2', 'GET', `${P}?chi_nhanh=CN1`)).statusCode]).toEqual([403, 403, 403, 403]);
    expect([(await mo('tn2')).statusCode, (await huy('ql2', p)).statusCode, (await huy('tn1', p)).statusCode, (await mo('la')).statusCode, (await huy('la', p)).statusCode]).toEqual([403, 403, 403, 404, 404]);
    expect((await ds('tn2')).total).toBe(0); expect(await k.ok(mo('tn1'))).toMatchObject({ issue_no: p.issue_no, status: 'approved', lines: [{ item_id: Y, unit_qty: '1' }] });
  });

  it('huỷ: cộng lại đúng số đã trừ, một lần; phải có lý do; CSDL không cho sửa, xoá, mở lại phiếu', async () => {
    const t = await ton(K1, Y), p = await k.ok(lap('tn1', dong([Y, '2'], [Y, '1']))) as Phieu; expect(await ton(K1, Y)).toBe(t - 3);
    expect((await huy('ql1', p, ' ')).statusCode).toBe(400);
    const r = await Promise.all([huy('ql1', p), huy('ql', p), huy('ql1', p)]); expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409, 409]); expect(await ma(huy('ql1', p))).toBe('409 ISSUE_STATE');
    expect(await ton(K1, Y)).toBe(t); await khop(); expect(await k.ok(k.goi('tn1', 'GET', `${P}/phieu/${p.issue_ref}`))).toMatchObject({ version: 2, status: 'cancelled', status_label: 'Đã huỷ', cancel_reason: 'lập nhầm' });
    expect((await pgq('SELECT type FROM event_outbox WHERE tenant_id = $1 AND subject = $2 ORDER BY seq', [A, p.issue_ref])).map((e) => e.type)).toEqual(['kiot.stock-issue.posted', 'kiot.stock-issue.cancelled']);
    const c = await k.ok(lap('tn1', dong([Y, '1']))) as Phieu, w = (ref: string) => `WHERE tenant_id = ${A} AND issue_ref = '${ref}'`;
    for (const q of [`UPDATE kiot_xuat_dc SET note = 'lén' ${w(c.issue_ref)}`, `DELETE FROM kiot_xuat_dc ${w(c.issue_ref)}`, `UPDATE kiot_xuat_dc SET status = 'approved', cancelled_at = NULL, cancelled_by = NULL ${w(p.issue_ref)}`,
      `UPDATE kiot_xuat_dc SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'x', kho = 'KHAC' ${w(c.issue_ref)}`]) await expect(pgq(q), q).rejects.toThrow('chỉ huỷ được');
    await expect(pgq(`UPDATE kiot_xuat_dc_dong SET qty_base = 9 WHERE tenant_id = ${A}`)).rejects.toThrow();
  });

  it('danh sách: mới nhất trước; lọc theo mã, lý do không dấu, trạng thái, ngày; tổng dòng, tổng số lượng; chia trang', async () => {
    const l = async (reason_code: string, ...d: [string, string, string?][]) => k.ok(lap('ql2', dong(...d), { reason_code })) as Promise<Phieu>;
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K2, lines: [{ item_id: X, counted: '1000' }, { item_id: Y, counted: '1000' }] }));
    const a = await l('XHH01', [X, '2', 'Thùng'], [Y, '3']), b = await l('XHH03', [X, '1']), c = await l('XDT_641', [Y, '1']); await k.ok(huy('ql2', b));
    await pgq('UPDATE kiot_xuat_dc SET doc_date = doc_date - 5 WHERE tenant_id = $1 AND issue_ref = $2', [A, a.issue_ref], true);
    const no = async (q: string) => (await ds('tn2', q)).rows.map((r) => r.issue_no);
    expect(await no('')).toEqual([c, b, a].map((p) => p.issue_no)); expect((await ds('tn2')).rows[2]).toMatchObject({ reason_label: 'Huỷ hàng hỏng', total_items: 2, total_qty: '5', status_label: 'Đã duyệt', kho: K2 });
    expect([await no(`code=${a.issue_no.slice(-5).toLowerCase()}`), await no('reason=huy%20hang'), await no('reason=xdt_641'), await no('reason=khong%20co'), await no('code=%25')]).toEqual([[a.issue_no], [b.issue_no, a.issue_no], [c.issue_no], [], []]);
    expect([await no('status=cancelled'), await no('status=approved'), await no(`from=${day(-1)}`), await no(`to=${day(-1)}`), await no(`from=${day(-5)}&to=${day(-5)}`)]).toEqual([[b.issue_no], [c.issue_no, a.issue_no], [c.issue_no, b.issue_no], [a.issue_no], [a.issue_no]]);
    expect((await k.goi('tn2', 'GET', `${P}?from=2026-02-30`)).statusCode).toBe(400);
    // L4-MAN-XDC: gõ chữ ở ô lọc của từng cột
    const [d, m, y] = [day(0).slice(8), day(0).slice(5, 7), day(0).slice(0, 4)], het = [c, b, a].map((p) => p.issue_no), u = encodeURIComponent;
    expect([await no(`status_text=${u('ĐÃ HU')}`), await no('status_text=da'), await no('status_text=nhap')]).toEqual([[b.issue_no], het, []]);
    expect([await no('items=2'), await no('items=1'), await no('items=x'), await no('quantity=5'), await no('quantity=1.'), await no('quantity=%25'), await no('quantity=0')]).toEqual([[a.issue_no], [c.issue_no, b.issue_no], [], [a.issue_no], [], [], []]);
    await pgq("UPDATE kiot_xuat_dc SET created_at = '2026-01-04T18:30:00Z' WHERE tenant_id = $1 AND issue_ref = $2", [A, a.issue_ref], true); // 01:30 ngày 5/1 giờ Việt Nam
    await pgq("UPDATE kiot_xuat_dc SET created_at = '2026-01-15T05:00:00Z' WHERE tenant_id = $1 AND issue_ref = $2", [A, b.issue_ref], true); // 5/1 không được khớp 15/01
    expect([await no('created=5/1'), await no('created=5/1/2026'), await no('created=04/01'), await no(`created=${u('05/01/2026 01:30')}`)]).toEqual([[a.issue_no], [a.issue_no], [], [a.issue_no]]);
    expect([await no(`created=${Number(d)}/${Number(m)}`), await no(`created=${Number(d)}/${m}/${y}`), await no(`created=${m}/${y}`), await no(`created=${d}/${m}/2020`), await no('created=%25')]).toEqual([[c.issue_no], [c.issue_no], [c.issue_no], [], []]);
    for (let i = 0; i < 48; i++) await l('XSD1', [Y, '1']);
    const t1 = await ds('tn2'), t2 = await ds('tn2', 'page=2'); expect([t1.total, t1.pages, t1.rows.length, t2.rows.map((r) => r.issue_no)]).toEqual([51, 2, 50, [a.issue_no]]);
  });

  it('sổ kho, thẻ kho: phiếu ở cột Xuất ĐC, có số phiếu, mở được phiếu gốc; huỷ thì cột về 0', async () => {
    const Z = await k.hang('ql', `Z${k.RUN}`, KQ, '20', [{ unit: 'Lốc', ratio: 6 }]), p = await k.ok(lap('tn1', dong([Z, '1', 'Lốc']), { kho: KQ, reason_code: 'XTA', note: 'khai trương' })) as Phieu, S = '/kiot/ton-kho', cot = async () => (await k.ok(k.goi('tn1', 'GET', `${S}/so-kho?kho=${KQ}&q=Z${k.RUN}`))).rows[0];
    expect(await cot()).toMatchObject({ xuat_dc: '6', dc_signed: '0', ton_cuoi: '14' });
    expect((await k.ok(k.goi('tn1', 'GET', `${S}/the-kho?kho=${KQ}&sku=Z${k.RUN}`))).rows.at(-1)).toMatchObject({ phieu: p.issue_no, doc_ref: p.issue_ref, xuat: '6', ton_luy_ke: '14', dien_giai: expect.stringContaining('Xuất điều chỉnh') });
    expect(await k.ok(k.goi('tn1', 'GET', `${S}/chung-tu?kho=${KQ}&ref=${p.issue_ref}`))).toMatchObject({ code: p.issue_no, type_label: 'Phiếu xuất điều chỉnh', note: 'Xuất tặng · khai trương', items: [{ sku: `Z${k.RUN}`, unit: 'Lốc', qty: '1' }] });
    await k.ok(huy('ql1', p)); expect(await cot()).toMatchObject({ xuat_dc: '0', ton_cuoi: '20' });
  });

  it('Open POS đang ghi (ADR-0010) ⇒ không lập, không huỷ được, tồn không đổi', async () => {
    const p = await k.ok(lap('tn1', dong([Y, '1']))) as Phieu, t = await ton(K1, Y);
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', coalesce(settings->'kiot', '{}') || '{"cutover":"legacy"}') WHERE id = $1`, [A]);
    expect([await ma(lap('tn1', dong([Y, '1']))), await ma(huy('ql1', p))]).toEqual(['409 CUTOVER_NO_SELL', '409 CUTOVER_NO_SELL']); expect(await ton(K1, Y)).toBe(t);
  });
});
