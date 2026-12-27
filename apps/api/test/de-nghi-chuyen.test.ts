// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:58 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — đề nghị điều chuyển qua HTTP thật trên PostgreSQL, đi tiếp tới phiếu chuyển kho. Luật theo open-pos@104b3075 deNghiKetoan.ts,
//   class-tgs-pos-ajax-po-request.php và open-ketoan@e387cf7f4 modules/de-nghi-dieu-chuyen.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 930000 + (Date.now() % 9000) * 2, B = A + 1, P = '/kiot/de-nghi-chuyen';
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, Z: string, K1: string, K2: string, KT: string;
type O = Record<string, unknown>; type DN = { request_ref: string; version: number; request_no: string; transfer: { transfer_ref: string } | null };
const lap = (ten: string, lines: O[], them: O = { to_chi_nhanh: 'CN2' }, idem?: string) => k.goi(ten, 'POST', P, { lines: lines.map((l, i) => ({ line_key: `d${i}`, ...l })), ...them }, idem);
const buoc = (ten: string, v: string, p: DN, them: O = {}) => k.goi(ten, 'POST', `${P}/${v}`, { request_ref: p.request_ref, ...them });
const ma = async (r: ReturnType<typeof lap>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`.trim(); };
const ton = async (kho: string, item = X) => Number((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, item]))[0]?.q ?? 0);
const phieu = (ten: string, ref: string) => k.goi(ten, 'GET', `/kiot/chuyen-kho/phieu/${ref}`);

beforeAll(async () => {
  const q = (branchScope?: string[]) => ({ tenant: A, role: 'kiot_quan_ly' as const, ...(branchScope ? { branchScope } : {}) }), t = (cn: string) => ({ tenant: A, role: 'kiot_thu_ngan' as const, branchScope: [cn] });
  k = await khung('kiotdn', { ql: q(), ql1: q(['CN1']), ql2: q(['CN2']), ql2x: { ...q(['CN2']), bo: ['kiot:chuyen-kho-lap'] }, tn1: t('CN1'), tn2: t('CN2'), tn3: t('CN3'), qlb: { tenant: B, role: 'kiot_quan_ly' } });
  [K1, K2, KT] = ['K1', 'K2', 'KT'].map((x) => `${x}${k.RUN}`) as [string, string, string];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2'); await k.quay(A, `C${k.RUN}`, `K3${k.RUN}`, 'CN3');
  X = await k.hang('ql', `X${k.RUN}`, K1, '20', [{ unit: 'Thùng', ratio: 24 }]); Y = await k.hang('ql', `Y${k.RUN}`, K1, '50'); Z = await k.hang('ql', `Z${k.RUN}`, K1, '0');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KT, lines: [{ item_id: X, counted: '1' }] }));
});
afterAll(() => k?.dong());

describe('L4-DE-NGHI đề nghị điều chuyển', () => {
  it('danh mục: kho tổng đứng trước, mọi chi nhánh khác, bỏ chính mình; lý do cố định; tên người lập', async () => {
    expect(await k.ok(k.goi('tn1', 'GET', `${P}/danh-muc`))).toEqual({ chi_nhanh: 'CN1', kho: K1, staff_name: 'tn1', can_approve: false, reasons: [{ code: 'XCKho', label: 'Xuất chuyển kho' }],
      receive: [{ chi_nhanh: null, kho: KT, is_parent: true }, { chi_nhanh: 'CN2', kho: K2, is_parent: false }, { chi_nhanh: 'CN3', kho: `K3${k.RUN}`, is_parent: false }] });
    expect((await k.goi('tn1', 'GET', `${P}/danh-muc?chi_nhanh=CN2`)).statusCode).toBe(403);
  });

  it('tìm hàng: còn tồn đứng trước, tồn nhiều trước, kèm tồn kho xuất, giá bán, ĐVT; khách tìm ở danh bạ chung', async () => {
    const r = await k.ok(k.goi('tn1', 'GET', `${P}/hang?q=${k.RUN}`));
    expect(r.kho).toBe(K1); expect(r.items.map((x: O) => [x.item_id, x.qty])).toEqual([[Y, '50'], [X, '20'], [Z, '0']]);
    expect(r.items[1]).toMatchObject({ unit: 'Chai', price: '100000', units: [{ unit: 'Chai' }, { unit: 'Thùng' }] });
    expect((await k.ok(k.goi('tn1', 'GET', `${P}/hang?q=${k.RUN}&limit=1`))).items.map((x: O) => x.item_id)).toEqual([Y]);
    expect((await k.goi('tn1', 'GET', `${P}/hang?q=${k.RUN}&limit=101`)).statusCode).toBe(400);
    await k.ok(k.goi('ql2', 'POST', '/catalog/partner', { code: `KH${k.RUN}`, name: 'Chị Lan', phone: '0900000001', kind: 'customer' }));
    expect((await k.ok(k.goi('tn1', 'GET', `/catalog/partner?q=KH${k.RUN}&f.kind.in=customer,both`))).data.map((x: O) => x.name)).toEqual(['Chị Lan']);
  });

  it('tìm hàng theo danh sách mã: khớp đúng mã hoặc mã vạch, không phân biệt hoa thường, kèm giá từng ĐVT; mã gần giống không trả; thiếu cả chữ lẫn mã ⇒ 400', async () => {
    const theo = async (codes: string) => (await k.ok(k.goi('tn1', 'GET', `${P}/hang?codes=${encodeURIComponent(codes)}`))).items as O[];
    await k.ok(k.goi('ql', 'POST', `/catalog/item/${Y}/codes`, { kind: 'barcode', code: `VACH${k.RUN}` }));
    expect((await theo(`x${k.RUN}, vach${k.RUN},Z${k.RUN},KHONG-CO`.toLowerCase())).map((x) => [x.item_id, x.qty])).toEqual([[X, '20'], [Y, '50'], [Z, '0']]);
    expect((await theo(`X${k.RUN}`))[0]).toMatchObject({ price: '100000', units: [{ unit: 'Chai', price: '100000' }, { unit: 'Thùng', price: '2400000' }] });
    expect(await theo(`X${k.RUN.slice(0, -1)}`)).toEqual([]);
    expect((await k.goi('tn1', 'GET', `${P}/hang`)).statusCode).toBe(400); expect((await k.goi('qlb', 'GET', `${P}/hang?codes=X${k.RUN}&chi_nhanh=CN1`)).statusCode).toBeGreaterThanOrEqual(400);
  });

  it('lập đề nghị: chưa đụng tồn, bỏ dòng số 0, giữ khách và lý do; bên nhận xem được nhưng không thấy tồn bên gửi; gửi lại cùng khoá không ra phiếu hai', async () => {
    const than = [{ item_id: X, qty: '12', note: 'gấp' }, { item_id: Y, qty: '0' }, { qty: '3' }], them = { to_chi_nhanh: 'CN2', partner_code: 'KH01', partner_name: 'Chị Lan', note: 'Chuyển giúp' };
    const p = await k.ok(lap('tn1', than, them, `dn-${k.RUN}`)), lai = await k.ok(lap('tn1', than, them, `dn-${k.RUN}`));
    expect(lai.request_ref).toBe(p.request_ref);
    expect(p).toMatchObject({ version: 1, status: 'pending', status_label: 'Chờ duyệt', doc_date: day(0), from_branch: 'CN1', from_kho: K1, to_branch: 'CN2', to_kho: K2, partner_code: 'KH01', partner_name: 'Chị Lan', reason_label: 'Xuất chuyển kho', total_qty: '12', transfer: null });
    expect(p.lines).toEqual([{ line_key: 'd0', item_id: X, sku: `X${k.RUN}`, name: `Hàng X${k.RUN}`, unit: 'Chai', qty_base: '12', stock_at: '20', note: 'gấp' }]);
    expect(await ton(K1)).toBe(20);
    expect((await k.ok(k.goi('tn2', 'GET', `${P}/phieu/${p.request_ref}`))).lines[0].stock_at).toBeNull();
    expect((await k.goi('tn3', 'GET', `${P}/phieu/${p.request_ref}`)).statusCode).toBe(403); expect((await k.goi('qlb', 'GET', `${P}/phieu/${p.request_ref}`)).statusCode).toBe(404);
  });

  it('dòng và nơi nhận sai: không còn dòng, mã lạ, cộng hai dòng vượt tồn, chưa chọn nơi nhận, chuyển cho chính mình ⇒ 400', async () => {
    expect(await ma(lap('tn1', [{ item_id: X, qty: '0' }]))).toBe('400 NO_LINES'); expect(await ma(lap('tn1', [{ item_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', qty: '1' }]))).toBe('400 ITEM_UNKNOWN');
    const qua = await lap('tn1', [{ item_id: X, qty: '15' }, { item_id: X, qty: '6' }]);
    expect(qua.statusCode).toBe(400); expect(qua.json().error.message).toBe(`Sản phẩm X${k.RUN} chỉ còn 20, không thể điều chuyển 21`);
    expect(await ma(lap('tn1', [{ item_id: X, qty: '1' }], {}))).toBe('400 TO_REQUIRED'); expect(await ma(lap('tn1', [{ item_id: X, qty: '1' }], { to_chi_nhanh: 'CN1' }))).toBe('400 TO_NOT_ALLOWED');
    expect((await lap('tn1', [{ item_id: X, qty: '1' }], { to_chi_nhanh: 'CN2', chi_nhanh: 'CN3' })).statusCode).toBe(403);
    expect(await k.ok(lap('tn1', [{ item_id: X, qty: '1' }], { to_kho: KT }))).toMatchObject({ to_branch: null, to_kho: KT });
  });

  it('sửa, huỷ: chỉ bên gửi, chỉ khi chờ duyệt, chỉ trong ngày; người duyệt toàn cửa hàng sửa được đề nghị cũ; bản cũ không ghi đè', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: X, qty: '2' }])), moi = { version: 1, to_chi_nhanh: 'CN3', lines: [{ line_key: 'm', item_id: Y, qty: '7' }] };
    expect((await buoc('tn2', 'sua', p, { ...moi, to_chi_nhanh: 'CN2' })).statusCode).toBe(403); expect((await buoc('tn2', 'huy', p)).statusCode).toBe(403); // bên nhận không sửa, không huỷ thay
    expect(await k.ok(buoc('tn1', 'sua', p, moi))).toMatchObject({ version: 2, to_branch: 'CN3', lines: [{ line_key: 'm', item_id: Y, qty_base: '7' }] });
    expect(await ma(buoc('tn1', 'sua', p, moi))).toBe('409 VERSION_STALE');
    await pgq('UPDATE kiot_de_nghi_chuyen SET doc_date = doc_date - 1 WHERE tenant_id = $1 AND request_ref = $2', [A, p.request_ref], true);
    expect(await ma(buoc('tn1', 'sua', p, { ...moi, version: 2 }))).toBe('409 REQUEST_DAY'); expect(await ma(buoc('ql1', 'huy', p))).toBe('409 REQUEST_DAY');
    expect(await k.ok(buoc('ql', 'sua', p, { ...moi, version: 2, note: 'sửa hộ' }))).toMatchObject({ version: 3, note: 'sửa hộ' });
    const h = await k.ok(lap('tn1', [{ item_id: X, qty: '2' }]));
    expect(await k.ok(buoc('tn1', 'huy', h, { reason: 'nhầm' }))).toMatchObject({ status: 'cancelled', close_reason: 'nhầm' });
    for (const v of ['huy', 'sua', 'duyet', 'tu-choi']) expect(await ma(buoc('ql', v, h, v === 'sua' ? { ...moi, version: 2 } : { reason: 'không cần nữa' })), v).toBe('409 REQUEST_STATE');
  });

  it('bên nhận duyệt ⇒ phiếu chuyển kho nháp đứng tên người đề nghị, tồn chưa đổi; bên gửi duyệt xuất rồi bên nhận nhận mới đổi tồn', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: X, qty: '5', note: 'n1' }, { item_id: Y, qty: '4' }], { to_chi_nhanh: 'CN2', note: 'bán chậm' }));
    const d = await k.ok(buoc('ql2', 'duyet', p, { note: 'ok' })), ref = d.transfer.transfer_ref;
    expect(d).toMatchObject({ status: 'converted', status_label: 'Đã lập chuyển kho', decided_by: 'user:ql2', transfer: { status: 'draft' } });
    expect([await ton(K1), await ton(K2)]).toEqual([20, 0]);
    expect(await k.ok(phieu('ql1', ref))).toMatchObject({ status: 'draft', created_by: 'user:tn1', from_kho: K1, to_kho: K2, note: `Theo đề nghị điều chuyển ${p.request_no} · bán chậm · ok`,
      lines: [{ item_id: X, qty_base: '5', note: 'n1' }, { item_id: Y, qty_base: '4' }] });
    expect((await k.goi('ql2', 'POST', '/kiot/chuyen-kho/duyet-xuat', { transfer_ref: ref })).statusCode).toBe(403); // bên nhận không xuất thay
    await k.ok(k.goi('ql1', 'POST', '/kiot/chuyen-kho/duyet-xuat', { transfer_ref: ref })); expect([await ton(K1), await ton(K2)]).toEqual([15, 0]);
    await k.ok(k.goi('tn2', 'POST', '/kiot/chuyen-kho/nhan', { transfer_ref: ref })); expect([await ton(K1), await ton(K2)]).toEqual([15, 5]);
    expect((await k.ok(k.goi('tn1', 'GET', `${P}/phieu/${p.request_ref}`))).transfer).toMatchObject({ transfer_ref: ref, status: 'received' });
    const ev = await pgq("SELECT type, data->>'transfer_ref' AS t FROM event_outbox WHERE tenant_id = $1 AND subject = $2 ORDER BY seq", [A, p.request_ref]);
    expect(ev).toEqual([{ type: 'kiot.transfer-request.submitted', t: null }, { type: 'kiot.transfer-request.converted', t: ref }]);
  });

  it('ai duyệt được: thu ngân, bên gửi, chi nhánh thứ ba đều 403; không có quyền lập phiếu chuyển kho thì không lập; năm người duyệt cùng lúc ra đúng một phiếu', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: Y, qty: '3' }]));
    for (const ai of ['tn1', 'tn2', 'ql1', 'tn3']) expect((await buoc(ai, 'duyet', p)).statusCode, ai).toBe(403);
    expect((await buoc('ql1', 'tu-choi', p, { reason: 'không gửi nữa' })).statusCode).toBe(403);
    expect((await buoc('ql2x', 'duyet', p)).statusCode).toBe(403); expect((await k.ok(k.goi('ql', 'GET', `${P}/phieu/${p.request_ref}`))).status).toBe('pending');
    const r = await Promise.all([1, 2, 3, 4, 5].map(() => buoc('ql', 'duyet', p)));
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409, 409, 409, 409]);
    expect((await pgq('SELECT count(*)::int AS n FROM kiot_chuyen_kho WHERE tenant_id = $1 AND note LIKE $2', [A, `%${p.request_no}%`]))[0]!.n).toBe(1);
  });

  it('chỉ duyệt rồi lập phiếu sau; đã duyệt vẫn từ chối được; từ chối phải có lý do từ 5 ký tự', async () => {
    const p = await k.ok(lap('tn1', [{ item_id: Y, qty: '1' }])), d = await k.ok(buoc('ql2', 'duyet', p, { lap_phieu: false }));
    expect(d).toMatchObject({ status: 'approved', version: 2, transfer: null }); expect(await k.ok(buoc('ql2', 'duyet', p, { lap_phieu: false }))).toMatchObject({ status: 'approved', version: 2 });
    expect(await ma(buoc('tn1', 'huy', p))).toBe('409 REQUEST_STATE');
    expect(await k.ok(buoc('ql2', 'duyet', p))).toMatchObject({ status: 'converted', version: 3 });
    const q = await k.ok(lap('tn1', [{ item_id: Y, qty: '1' }])); await k.ok(buoc('ql', 'duyet', q, { lap_phieu: false }));
    expect((await buoc('ql2', 'tu-choi', q, { reason: 'đầy' })).statusCode).toBe(400);
    expect(await k.ok(buoc('ql2', 'tu-choi', q, { reason: 'kho đã đầy' }))).toMatchObject({ status: 'rejected', close_reason: 'kho đã đầy' });
  });

  it('danh sách: hai phía, lọc ngày, trạng thái, mã, nơi nhận; nút sửa và nút duyệt đúng người; đề nghị không xoá được', async () => {
    const ds = async (ten: string, q = '') => await k.ok(k.goi(ten, 'GET', `${P}?${q}`)), all = await ds('tn1');
    expect(all).toMatchObject({ chi_nhanh: 'CN1', page: 1, pages: 1, total: all.items.length }); expect(all.items.length).toBe(8);
    expect((await ds('tn1', `to=${day(-1)}`)).items.map((x: O) => [x.to_branch, x.editable])).toEqual([['CN3', false]]);
    expect((await ds('ql', `chi_nhanh=CN1&to=${day(-1)}`)).items[0].editable).toBe(true);
    expect(new Set((await ds('tn1', 'status=converted')).items.map((x: O) => x.status))).toEqual(new Set(['converted']));
    expect((await ds('tn1', `q=${all.items[0].request_no}`)).items.length).toBe(1); expect((await ds('tn2', 'to_branch=CN3')).items).toEqual([]);
    expect((await ds('tn2', 'from_branch=CN1')).total).toBe((await ds('tn2')).total); expect((await ds('tn2', 'from_branch=CN2')).items).toEqual([]);
    const cho = (x: O) => x.status === 'pending' && x.to_branch === 'CN2';
    expect((await ds('ql2')).items.filter(cho).map((x: O) => [x.can_decide, x.editable])).toEqual([[true, false]]); expect((await ds('tn2')).items.some((x: O) => x.can_decide)).toBe(false);
    expect((await ds('ql1')).items.some((x: O) => x.can_decide)).toBe(false); expect((await k.goi('tn3', 'GET', `${P}?chi_nhanh=CN1`)).statusCode).toBe(403);
    await expect(pgq('DELETE FROM kiot_de_nghi_chuyen WHERE tenant_id = $1', [A])).rejects.toThrow('không sửa được');
  });
});
