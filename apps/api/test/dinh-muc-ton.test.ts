// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:44 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — đăng ký, duyệt định mức tồn và gợi ý theo tốc độ bán qua HTTP thật trên PostgreSQL. Luật theo open-pos@104b3075 includes/stock-max/*,
//   maxRequest.ts và open-ketoan@e387cf7f4 phan-he/mua-hang/ton-max.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 910000 + (Date.now() % 9000) * 2, B = A + 1, P = '/kiot/ton-max';
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, Z: string, K1: string, Q1: string, K2: string;
type Dong = Record<string, unknown>;
const lap = (ten: string, lines: Dong[], them: object = {}) => k.goi(ten, 'POST', `${P}/phieu`, { kind: 'existing', lines: lines.map((l, i) => ({ line_key: `d${i}`, ...l })), ...them });
const buoc = (ten: string, v: string, p: { doc_ref: string; version: number }, them: object = {}) => k.goi(ten, 'POST', `${P}/${v}`, { doc_ref: p.doc_ref, ...(v === 'duyet' || v === 'sua' ? { version: p.version } : {}), ...them });
const ma = async (r: ReturnType<typeof lap>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`.trim(); };
const muc = async (item: string, kho = K1) => (await pgq('SELECT trim_scale(max_qty)::text AS m FROM kiot_dinh_muc WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, item]))[0]?.m ?? null;

beforeAll(async () => {
  k = await khung('kiotdm', { ql: { tenant: A, role: 'kiot_quan_ly' }, qlcn: { tenant: A, role: 'kiot_quan_ly', branchScope: ['CN1'] }, tn1: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] },
    tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, qlb: { tenant: B, role: 'kiot_quan_ly' } });
  [K1, Q1, K2] = ['K1', 'Q1', 'K2'].map((x) => `${x}${k.RUN}`) as [string, string, string];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `Q${k.RUN}`, Q1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2'); await k.quay(B, `A${k.RUN}`, K1, 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, K1, '500'); Y = await k.hang('ql', `Y${k.RUN}`, K1, '5'); Z = await k.hang('ql', `Z${k.RUN}`, K1, '0');
  const ban = async (qty: string, lui: number, huy = false) => {
    const s = await k.ban('ql', `A${k.RUN}`, X, [{ method: 'TM', amount: String(100000 * Number(qty)) }], qty), [d] = await pgq('SELECT doc_ref FROM kiot_sale WHERE tenant_id = $1 AND sale_no = $2', [A, s.sale_no]);
    await pgq(`UPDATE kiot_stock_move SET created_at = $3::timestamptz WHERE tenant_id = $1 AND source_doc_ref = $2`, [A, d!.doc_ref, `${day(-lui)} 00:10+07`], true);
    if (huy) await pgq(`UPDATE kiot_sale SET voided_at = now(), voided_by = 'thử', void_reason = 'thử' WHERE tenant_id = $1 AND doc_ref = $2`, [A, d!.doc_ref], true);
    return s;
  };
  const s = await ban('4', 0); await ban('3', 2); await ban('3', 6); await ban('90', 7); await ban('50', 1, true);
  await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: `A${k.RUN}`, sale_no: s.sale_no, refund_method: 'TM', reason: 'đổi ý', lines: [{ line_key: '1', qty: '1' }] }));
});
afterAll(() => k?.dong());

describe('L4-DINH-MUC định mức tồn', () => {
  it('gợi ý: bán trong 7 ngày gồm hôm nay theo giờ Việt Nam, bỏ đơn huỷ, không trừ hàng trả; mã không bán gợi ý 0; mã bán nhiều đứng trước', async () => {
    const r = await k.ok(k.goi('tn1', 'GET', `${P}/goi-y?chi_nhanh=CN1`));
    expect(r).toMatchObject({ chi_nhanh: 'CN1', kho: K1, window_days: 7 });
    expect(r.rows).toEqual([
      expect.objectContaining({ item_id: X, current_max: null, total: '10', days_with_sales: 3, avg_per_day: '1.4286', suggested_max: '10' }),
      expect.objectContaining({ item_id: Y, total: '0', on_hand: '5', suggested_max: '0' })]);
    expect((await k.ok(k.goi('tn1', 'GET', `${P}/goi-y?chi_nhanh=CN1&window_days=8`))).rows[0]).toMatchObject({ total: '100', suggested_max: '88' });
  });
  it('gợi ý theo danh sách mã: khớp đúng mã, không phân biệt hoa thường, kể cả mã chưa bán, chưa có tồn; mã gần giống hoặc của cửa hàng khác không trả', async () => {
    await pgq('UPDATE cc_items SET code = lower(code) WHERE tenant_id = $1 AND id = $2', [A, Z], true); // mã nhập từ hệ khác có thể là chữ thường
    const r = await k.ok(k.goi('tn1', 'GET', `${P}/goi-y?chi_nhanh=CN1&codes=${encodeURIComponent(` x${k.RUN} ,Z${k.RUN},Y,LA${k.RUN}`)}`));
    expect(r.rows.map((x: { item_id: string; suggested_max: string }) => [x.item_id, x.suggested_max])).toEqual([[X, '10'], [Z, '0']]);
    expect((await k.ok(k.goi('qlb', 'GET', `${P}/goi-y?codes=X${k.RUN}`))).rows).toEqual([]);
  });
  it('xem phiếu: tên người lập, phiếu của mình hay của người khác; danh sách có số dòng chờ gắn mã và lúc cập nhật', async () => {
    const p = await k.ok(lap('tn1', [{ name: 'Hàng chờ mã', max: '3' }, { item_id: Y, max: '1' }], { kind: 'new_item', submit: false })), [u] = await pgq("INSERT INTO users (tenant_id, email, full_name, password_hash, role) VALUES ($1, $2, 'Chị Mai', 'x', 'kiot_thu_ngan') RETURNING id::text AS id", [A, `mai${k.RUN}@vi-du.test`]);
    const xem = (ai: string) => k.ok(k.goi(ai, 'GET', `${P}/phieu/${p.doc_ref}`));
    expect([(await xem('tn1')).mine, (await xem('ql')).mine, (await xem('tn1')).created_by_name]).toEqual([true, false, 'user:tn1']);
    await pgq('UPDATE kiot_dinh_muc_phieu SET created_by = $3 WHERE tenant_id = $1 AND doc_ref = $2', [A, p.doc_ref, `user:${u!.id}`], true);
    expect(await xem('tn1')).toMatchObject({ mine: false, created_by_name: 'Chị Mai', approved_by_name: null });
    const d = (await k.ok(k.goi('tn1', 'GET', `${P}/phieu?chi_nhanh=CN1&kind=new_item`))).items.find((x: { doc_ref: string }) => x.doc_ref === p.doc_ref);
    expect(d).toMatchObject({ created_by_name: 'Chị Mai', unlinked: 1, line_count: 2, approved_by_name: null }); expect(Date.parse(d.updated_at)).toBeGreaterThanOrEqual(Date.parse(d.created_at));
    expect((await k.ok(k.goi('tn1', 'GET', `${P}/goi-y?chi_nhanh=CN1&q=z${k.RUN}`))).rows).toEqual([expect.objectContaining({ item_id: Z, current_max: null, total: '0' })]);
  });

  it('bán theo ngày: đủ từng ngày kể cả ngày không bán, tổng và trung bình khớp gợi ý', async () => {
    const r = await k.ok(k.goi('tn1', 'GET', `${P}/ban-theo-ngay?chi_nhanh=CN1&sku=X${k.RUN}`));
    expect(r).toMatchObject({ total: '10', avg: '1.4286', window_days: 7 });
    expect(r.days).toEqual([-6, -5, -4, -3, -2, -1, 0].map((n) => ({ date: day(n), qty: ({ '-6': '3', '-2': '3', 0: '4' } as Record<string, string>)[n] ?? '0' })));
  });

  it('gửi phiếu chưa đổi định mức; công ty duyệt với số chốt mới đổi; báo cáo tồn hiện định mức và số cần nhập', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: X, max: '600' }, { item_id: Z, max: '12', note: 'Tết' }, { item_id: Y, max: '0' }]));
    expect(p).toMatchObject({ status: 'submitted', status_label: 'Chờ duyệt', version: 1, chi_nhanh: 'CN1' });
    expect(p.lines.map((l: Dong) => [l.item_id, l.current_max, l.suggested_max])).toEqual([[X, '0', '10'], [Z, '0', '0']]); // Y đề nghị 0 = đang 0 nên bỏ qua
    expect(await muc(X)).toBeNull();
    const d = await k.ok(buoc('ql', 'duyet', p, { review_note: 'giảm bớt', cells: [{ line_key: 'd0', chi_nhanh: 'CN1', max: '450.5' }] }));
    expect(d).toMatchObject({ status: 'approved', version: 2, review_note: 'giảm bớt', pending_apply: 0 });
    expect(d.lines[0].cells).toEqual([{ chi_nhanh: 'CN1', kho: K1, proposed_max: '600', final_max: '450.5', applied: true }]);
    expect([await muc(X), await muc(Z), await muc(X, Q1)]).toEqual(['450.5', '12', null]);
    const rows = (await k.ok(k.goi('tn1', 'GET', '/kiot/ton-kho/bao-cao?chi_nhanh=CN1'))).rows as Dong[], cua = (i: string) => rows.find((x) => x.item_id === i);
    expect(cua(X)).toMatchObject({ qty: '351', max: '450.5', need: '99.5' });
    expect(cua(Z)).toMatchObject({ kho: K1, qty: '0', max: '12', need: '12' }); // hết hàng nhưng có định mức thì vẫn có dòng
    expect(cua(Y)).toMatchObject({ qty: '5', max: null, need: null });
    const [ev] = await pgq("SELECT data FROM event_outbox WHERE tenant_id = $1 AND type = 'kiot.stock-max.approved' AND subject = $2", [A, p.doc_ref]);
    expect(ev!.data).toMatchObject({ doc_no: p.doc_no, version: 2, status: 'approved', chi_nhanh: 'CN1' });
    expect((ev!.data as { levels: Dong[] }).levels.map((l) => [l.kho, l.item_id, l.before, l.max]).sort()).toEqual([[K1, X, null, '450.5'], [K1, Z, null, '12']].sort());
  });

  it('lần sau người lập thấy định mức hiện tại; mọi dòng giữ nguyên thì không lập được phiếu; duyệt lần nữa ghi đè', async () => {
    expect(await ma(lap('tn1', [{ item_id: X, max: '450.5000' }]))).toBe('400 NOTHING_CHANGED');
    const p = await k.ok(lap('tn1', [{ item_id: X, max: '20' }]));
    expect(p.lines[0]).toMatchObject({ current_max: '450.5' });
    await k.ok(buoc('ql', 'duyet', p)); expect(await muc(X)).toBe('20');
    expect(await ma(buoc('ql', 'duyet', { ...p, version: 2 }))).toBe('409 REQUEST_STATE');
    expect(await ma(buoc('ql', 'huy', p))).toBe('409 REQUEST_STATE'); expect(await ma(buoc('tn1', 'sua', { ...p, version: 2 }, { lines: [{ line_key: 'a', item_id: X, max: '1' }] }))).toBe('409 REQUEST_STATE');
    expect(await muc(X)).toBe('20');
  });

  it('nháp: sửa được, gửi duyệt sau, chi nhánh tự huỷ; phiếu đã gửi chỉ công ty huỷ; bản cũ không ghi đè bản mới', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: Y, max: '30' }], { submit: false }));
    expect(p.status).toBe('draft'); expect(await ma(buoc('ql', 'duyet', p))).toBe('409 REQUEST_STATE');
    const s = await k.ok(buoc('tn1', 'sua', p, { submit: true, lines: [{ line_key: 'm', item_id: Y, max: '31' }] }));
    expect(s).toMatchObject({ status: 'submitted', version: 2, title: p.title, lines: [{ line_key: 'm', cells: [{ proposed_max: '31' }] }] });
    expect(await ma(buoc('tn1', 'sua', p, { lines: [{ line_key: 'm', item_id: Y, max: '99' }] }))).toBe('409 VERSION_STALE');
    expect(await ma(buoc('ql', 'duyet', p))).toBe('409 VERSION_STALE'); // người duyệt đang nhìn bản cũ
    expect((await buoc('tn1', 'huy', s)).statusCode).toBe(403);
    expect(await k.ok(buoc('ql', 'huy', s, { reason: 'thừa hàng' }))).toMatchObject({ status: 'cancelled', review_note: 'thừa hàng' });
    expect(await ma(buoc('ql', 'duyet', { ...s, version: 3 }))).toBe('409 REQUEST_STATE'); expect(await muc(Y)).toBeNull();
    const n = await k.ok(lap('tn1', [{ item_id: Y, max: '30' }], { submit: false }));
    expect(await k.ok(buoc('tn1', 'huy', n))).toMatchObject({ status: 'cancelled' });
  });

  it('chi nhánh không tự duyệt: thu ngân và cả quản lý của một chi nhánh đều 403; định mức không đổi', async () => {
    const p = await k.ok(lap('qlcn', [{ item_id: Y, max: '40' }]));
    for (const ai of ['tn1', 'qlcn']) expect((await buoc(ai, 'duyet', p)).statusCode, ai).toBe(403);
    expect(await muc(Y)).toBeNull(); await k.ok(buoc('ql', 'huy', p));
  });

  it('hàng mới: công ty đăng ký một lần cho nhiều chi nhánh; dòng có mã ghi ngay khi duyệt, dòng chưa có mã chờ gắn mã rồi mới ghi', async () => {
    const p = await k.ok(lap('ql', [{ name: 'Sữa demo', ncc_sku: '8930000000012', unit: 'Hộp', pack: '24', cells: [{ chi_nhanh: 'CN1', max: '12' }, { chi_nhanh: 'CN2', max: '6' }] }, { item_id: Y, cells: [{ chi_nhanh: 'CN2', max: '3' }] }], { kind: 'new_item', chi_nhanh: 'CN1' }));
    expect(p).toMatchObject({ unlinked: 1, lines: [{ item_id: null, name: 'Sữa demo', pack: '24' }, { item_id: Y }] });
    const d = await k.ok(buoc('ql', 'duyet', p));
    expect(d).toMatchObject({ status: 'approved', pending_apply: 1 }); expect([await muc(Y, K2), await muc(Y)]).toEqual(['3', null]);
    const M = await k.hang('ql', `M${k.RUN}`, K1, '0'), gan = (item: string, dong = 'd0', ten = 'ql') => k.goi(ten, 'POST', `${P}/gan-ma`, { doc_ref: p.doc_ref, line_key: dong, item_id: item });
    expect(await ma(gan(Y))).toBe('400 ITEM_DUPLICATE'); expect((await gan(M, 'd0', 'qlcn')).statusCode).toBe(403);
    expect(await k.ok(gan(M))).toMatchObject({ unlinked: 0, pending_apply: 0, lines: [{ name: 'Sữa demo', sku: `M${k.RUN}` }, {}] });
    expect([await muc(M), await muc(M, K2)]).toEqual(['12', '6']); expect(await ma(gan(X))).toBe('409 REQUEST_STATE');
    // chi nhánh chỉ thấy ô của mình
    const xem = await k.ok(k.goi('tn2', 'GET', `${P}/phieu/${p.doc_ref}`));
    expect(xem.lines[0].cells).toEqual([expect.objectContaining({ chi_nhanh: 'CN2', proposed_max: '6' })]);
  });

  it('dòng sai: thiếu mã, mã lạ, hai dòng một mã, thiếu số, số âm, số cho chi nhánh khác ⇒ chặn cả phiếu', async () => {
    expect(await ma(lap('tn1', [{ name: 'abc', max: '1' }]))).toBe('400 ITEM_REQUIRED');
    expect(await ma(lap('tn1', [{ item_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', max: '1' }]))).toBe('400 ITEM_UNKNOWN');
    expect(await ma(lap('tn1', [{ item_id: Y, max: '1' }, { item_id: Y, max: '2' }]))).toBe('400 ITEM_DUPLICATE');
    expect(await ma(lap('tn1', [{ item_id: Y }]))).toBe('400 MAX_REQUIRED'); expect((await lap('tn1', [{ item_id: Y, max: '-1' }])).statusCode).toBe(400);
    expect(await ma(lap('tn1', [{ item_id: Y, max: '1', cells: [{ chi_nhanh: 'CN2', max: '1' }] }]))).toBe('400 CELLS_NOT_ALLOWED');
    expect(await ma(lap('tn1', [{ max: '1' }], { kind: 'new_item' }))).toBe('400 NAME_REQUIRED');
    expect((await lap('tn1', [{ name: 'Hàng mới', cells: [{ chi_nhanh: 'CN2', max: '9' }] }], { kind: 'new_item' })).statusCode).toBe(403);
    expect((await lap('tn2', [{ item_id: Y, max: '1' }], { chi_nhanh: 'CN1' })).statusCode).toBe(403); expect(await ma(lap('ql', [{ item_id: Y, max: '1' }]))).toBe('400 BRANCH_REQUIRED');
  });

  it('danh sách lọc loại, trạng thái, chữ; chi nhánh khác và cửa hàng khác không thấy; bối cảnh nêu chi nhánh và ai duyệt được', async () => {
    const ds = async (ten: string, q = '') => (await k.ok(k.goi(ten, 'GET', `${P}/phieu?${q}`))).items as Dong[];
    expect((await ds('tn1', 'kind=existing')).length).toBe(6 - 1); expect((await ds('tn1', 'status=cancelled')).length).toBe(3); expect((await ds('tn1', 'q=demo')).map((x) => x.kind)).toEqual(['new_item']);
    expect((await ds('tn2')).map((x) => x.kind)).toEqual(['new_item']); expect(await ds('qlb')).toEqual([]);
    const [p] = await ds('ql', 'kind=existing');
    expect((await k.goi('tn2', 'GET', `${P}/phieu/${p!.doc_ref}`)).statusCode).toBe(403); expect((await k.goi('qlb', 'GET', `${P}/phieu/${p!.doc_ref}`)).statusCode).toBe(404);
    expect((await k.goi('tn2', 'GET', `${P}/phieu?chi_nhanh=CN1`)).statusCode).toBe(403); expect((await k.goi('tn2', 'GET', `${P}/goi-y?chi_nhanh=CN1`)).statusCode).toBe(403);
    expect(await k.ok(k.goi('ql', 'GET', `${P}/boi-canh`))).toMatchObject({ shop_name: `kiotdm-test-${A}`, is_warehouse: true, can_approve: true, window_days: 7, shops: [{ chi_nhanh: 'CN1', kho: K1 }, { chi_nhanh: 'CN2', kho: K2 }] });
    expect(await k.ok(k.goi('qlcn', 'GET', `${P}/boi-canh`))).toMatchObject({ is_warehouse: false, can_approve: false, shops: [{ chi_nhanh: 'CN1', kho: K1 }] });
  });

  it('xem lại một phiếu hàng có sẵn; tìm hàng cho chi nhánh khác thấy cả mã chưa từng có ở kho đó', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: Z, max: '77' }]));
    expect(await k.ok(k.goi('tn1', 'GET', `${P}/phieu/${p.doc_ref}`))).toMatchObject({ doc_ref: p.doc_ref, kind: 'existing', status: 'submitted', lines: [{ item_id: Z, cells: [{ chi_nhanh: 'CN1', proposed_max: '77' }] }] });
    const W = await k.hang('ql', `W${k.RUN}`, K1, '3');
    expect((await k.ok(k.goi('ql', 'GET', `${P}/goi-y?chi_nhanh=CN2&q=W${k.RUN}`))).rows).toEqual([expect.objectContaining({ item_id: W, on_hand: '0', current_max: null })]);
    await k.ok(buoc('ql', 'huy', p));
  });

  it('hàng mới trước khi duyệt: đổi tên, đổi mã nhà cung cấp, đổi số một ô, bỏ một dòng; duyệt theo bản đã sửa', async () => {
    const o = (a: string, b: string) => [{ chi_nhanh: 'CN1', max: a }, { chi_nhanh: 'CN2', max: b }];
    const p = await k.ok(lap('ql', [{ name: 'Sữa gõ sai', ncc_sku: '1', unit: 'Hộp', cells: o('5', '6') }, { name: 'Bỏ đi', unit: 'Hộp', cells: o('1', '1') }], { kind: 'new_item', chi_nhanh: 'CN1' }));
    const s = await k.ok(buoc('ql', 'sua', p, { kind: 'new_item', lines: [{ line_key: 'd0', name: 'Sữa đúng tên', ncc_sku: '2', unit: 'Hộp', cells: o('5', '9') }] }));
    expect(s).toMatchObject({ version: 2, lines: [{ line_key: 'd0', name: 'Sữa đúng tên', ncc_sku: '2', cells: [{ chi_nhanh: 'CN1', proposed_max: '5' }, { chi_nhanh: 'CN2', proposed_max: '9' }] }] });
    expect(s.lines.length).toBe(1); expect((await k.ok(buoc('ql', 'duyet', s))).lines).toMatchObject([{ name: 'Sữa đúng tên' }]);
  });

  it('hai người duyệt cùng lúc chỉ một được; phiếu đã duyệt và ô đã ghi không sửa được cả bằng SQL', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: X, max: '77' }]));
    const r = await Promise.all([1, 2, 3].map(() => buoc('ql', 'duyet', p)));
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409, 409]); expect(await muc(X)).toBe('77');
    const [h] = await pgq('SELECT id FROM kiot_dinh_muc_phieu WHERE tenant_id = $1 AND doc_ref = $2', [A, p.doc_ref]);
    await expect(pgq(`UPDATE kiot_dinh_muc_phieu SET status = 'submitted', approved_at = NULL, approved_by = NULL WHERE id = $1`, [h!.id])).rejects.toThrow('không sửa được');
    await expect(pgq('UPDATE kiot_dinh_muc_o SET final_max = 1 WHERE phieu_id = $1', [h!.id])).rejects.toThrow('không sửa được');
    await expect(pgq('DELETE FROM kiot_dinh_muc_phieu WHERE id = $1', [h!.id])).rejects.toThrow('không sửa được');
  });
});
