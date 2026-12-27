// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:14 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — trả quá hạn, trả đơn cửa hàng khác, hàng lỗi, đơn có hoá đơn mã số thuế: API và PostgreSQL thật, nhà cung cấp hoá đơn giả lập.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_900_000 + (Date.now() % 9000), B = A + 10000, MST = '0101243150';
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q1 = '', Q2 = '', K1 = '', K2 = '', LOI = '', AO = '';
const ma = async (r: ReturnType<typeof k.goi>) => { const x = await r, d = x.json().error?.details; return [x.statusCode, d?.code, ...(d?.cause ? [d.cause] : [])]; };
const ban = async (qty = '3', lui = 0): Promise<Row> => {
  const s = await k.ban('ql', Q1, AO, [{ method: 'TM', amount: String(Number(qty) * 100000) }], qty);
  if (lui) await pgq('UPDATE kiot_sale SET business_date = $3 WHERE tenant_id = $1 AND sale_no = $2', [A, s.sale_no, day(-lui)], true);
  return s;
};
const dong = (qty: string, condition?: string) => [{ line_key: '1', qty, ...(condition ? { condition } : {}) }];
const tra = (s: Row, qty: string, them: object = {}, ten = 'ql', quay = Q1) => k.goi(ten, 'POST', '/kiot/tra-hang', { quay, sale_no: s.sale_no, reason: 'Khách đổi ý', refund_method: 'TM', lines: dong(qty), ...them });
const xin = (s: Row, qty = '1', them: object = {}, ten = 'ql', quay = Q1) => k.goi(ten, 'POST', '/kiot/tra-hang/yeu-cau', { quay, sale_no: s.sale_no, reason: 'Khách đi xa mới về', lines: dong(qty), ...them });
const quyet = (id: string, approve: boolean, note = '', ten = 'duyet') => k.goi(ten, 'POST', `/kiot/tra-hang/yeu-cau/${id}/quyet-dinh`, { approve, note });
const luat = (branch: string, them: object = {}) => k.goi('ql', 'PUT', '/kiot/cai-dat/tra-hang', { branch, tax_code: MST, bad_kho: '', return_days: null, accept_other: true, reason: 'thử luật trả', ...them });
const xem = (s: Row, quay: string, ten = 'ql'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/tra-hang/chuan-bi?sale_no=${s.sale_no}&quay=${quay}`));
const ton = async (kho: string) => Number((await pgq('SELECT qty_base FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [A, kho, AO]))[0]?.qty_base ?? 0);

beforeAll(async () => {
  const ql = { tenant: A, role: 'kiot_quan_ly' as const };
  k = await khung('kiotdt', { ql: { ...ql, them: ['kiot:cau-hinh-sua'] }, duyet: ql, lap: { ...ql, bo: ['kiot:tra-hang-duyet'] }, cn2: { ...ql, branchScope: ['CN2'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, kt: { ...ql, them: ['kiot:tra-hang-hoa-don'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q1 = `T1${k.RUN}`; Q2 = `T2${k.RUN}`; K1 = `K1${k.RUN}`; K2 = `K2${k.RUN}`; LOI = `LOI${k.RUN}`;
  await k.quay(A, Q1, K1, 'CN1'); await k.quay(A, Q2, K2, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, K1, '1000');
});
afterAll(() => k?.dong());

describe('L2-TRA-DUYET trả quá hạn', () => {
  it('gửi yêu cầu, người khác duyệt, lập phiếu đúng nội dung; dùng xong thì không dùng lại', async () => {
    const s = await ban('3', 10);
    expect(await ma(tra(s, '1', {}, 'lap'))).toEqual([400, 'RETURN_EXPIRED']);
    const y: Row = await k.ok(xin(s, '1', { note: 'nhờ xem giúp' }, 'lap'));
    expect(y).toMatchObject({ status: 'pending', late: true, cross_shop: false, sale_no: s.sale_no, sale_branch: 'CN1', branch: 'CN1', deadline: day(-7), refund_total: '100000', requested_by_name: 'lap', return_no: '',
      lines: [{ line_key: '1', sku: `AO${k.RUN}`, unit: 'Chai', qty: '1', condition: 'good', refund: '100000' }], log: [{ step: 'submit', by: 'lap', note: 'Khách đi xa mới về' }] });
    expect(await ma(tra(s, '1', { approval_id: y.request_id }, 'lap'))).toEqual([409, 'RETURN_REQUEST_STATE']);
    expect(await k.ok(quyet(y.request_id, true, 'khách quen'))).toMatchObject({ status: 'approved', decided_by_name: 'duyet', decision_note: 'khách quen' });
    expect(await ma(tra(s, '2', { approval_id: y.request_id }, 'lap'))).toEqual([400, 'RETURN_REQUEST_MISMATCH']);
    const p: Row = await k.ok(tra(s, '1', { approval_id: y.request_id }, 'lap'));
    expect(p).toMatchObject({ late: true, total: '100000', lines: [{ condition: 'good', kho: K1 }] });
    expect((await pgq('SELECT approved_by, approval_note FROM kiot_return WHERE tenant_id = $1 AND return_no = $2', [A, p.return_no]))[0]).toEqual({ approved_by: 'user:duyet', approval_note: 'khách quen' });
    expect((await xem(s, Q1)).requests).toMatchObject([{ request_id: y.request_id, status: 'used', return_no: p.return_no, log: [{ step: 'submit' }, { step: 'approve', by: 'duyet' }, { step: 'use', note: p.return_no }] }]);
    expect(await ma(tra(s, '1', { approval_id: y.request_id }, 'lap'))).toEqual([409, 'RETURN_REQUEST_STATE']);
  });

  it('người gửi không tự duyệt hay từ chối; từ chối phải có lý do; đã quyết thì thôi; sau khi bị từ chối gửi lại được', async () => {
    const s = await ban('2', 10), y: Row = await k.ok(xin(s));
    expect((await quyet(y.request_id, true, '', 'ql')).statusCode).toBe(403);
    expect((await quyet(y.request_id, false, 'không nhận', 'ql')).statusCode).toBe(403);
    expect((await quyet(y.request_id, true, '', 'tn')).statusCode).toBe(403);
    expect((await quyet(y.request_id, true, '', 'khac')).statusCode).toBe(404);
    expect(await ma(quyet(y.request_id, false, ' a '))).toEqual([400, 'RETURN_REQUEST_REASON']);
    expect(await ma(xin(s, '2'))).toEqual([409, 'RETURN_REQUEST_OPEN']);
    expect(await k.ok(quyet(y.request_id, false, 'quá lâu'))).toMatchObject({ status: 'rejected', decision_note: 'quá lâu' });
    expect(await ma(quyet(y.request_id, true))).toEqual([409, 'RETURN_REQUEST_STATE']);
    expect(await ma(tra(s, '1', { approval_id: y.request_id }))).toEqual([409, 'RETURN_REQUEST_STATE']);
    expect(await k.ok(xin(s, '2'))).toMatchObject({ status: 'pending' });
  });

  it('còn trong hạn thì không cho gửi; đơn huỷ, trả quá số còn lại, thiếu lý do thì từ chối ngay lúc gửi; yêu cầu của đơn khác không dùng được', async () => {
    const moi = await ban('1'), cu = await ban('1', 10), khac = await ban('1', 10);
    expect(await ma(xin(moi))).toEqual([409, 'RETURN_REQUEST_NOT_NEEDED']);
    expect(await ma(xin(cu, '2'))).toEqual([400, 'RETURN_QTY']);
    expect(await ma(xin(cu, '1', { reason: ' ' }))).toEqual([400, 'RETURN_REASON']);
    expect((await xin(cu, '1', {}, 'tn')).statusCode).toBe(403);
    const y: Row = await k.ok(xin(cu)); await k.ok(quyet(y.request_id, true));
    expect(await ma(tra(khac, '1', { approval_id: y.request_id }))).toEqual([400, 'RETURN_REQUEST_MISMATCH']);
    const p: Row = await k.ok(tra(cu, '1', { approval_id: y.request_id })); // duyệt không ghi chú: phiếu nhắc số yêu cầu
    expect((await pgq('SELECT approval_note FROM kiot_return WHERE tenant_id = $1 AND return_no = $2', [A, p.return_no]))[0]!.approval_note).toBe(`Theo yêu cầu duyệt số ${y.request_id}`);
    await pgq("UPDATE kiot_sale SET sale_status = 'voided' WHERE tenant_id = $1 AND sale_no = $2", [A, khac.sale_no], true);
    expect(await ma(xin(khac))).toEqual([409, 'SALE_NOT_RETURNABLE']);
  });

  it('hai người cùng gửi, rồi cùng lập phiếu theo một yêu cầu: mỗi thứ chỉ một', async () => {
    const s = await ban('4', 10), hai = await Promise.all([xin(s), xin(s, '1', {}, 'lap')]);
    expect(hai.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const id = hai.find((r) => r.statusCode === 201)!.json().data.request_id;
    await k.ok(quyet(id, true));
    const p = await Promise.all([1, 2, 3].map(() => tra(s, '1', { approval_id: id })));
    expect(p.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    expect((await xem(s, Q1)).lines[0].returnable_qty).toBe('3');
  });

  it('chi nhánh có hạn trả riêng thì theo hạn đó, kể cả 0 ngày; bỏ khai thì về hạn chung', async () => {
    const hom = await ban('1', 1), lau = await ban('1', 10);
    await k.ok(luat('CN1', { return_days: 0 }));
    expect(await xem(hom, Q1)).toMatchObject({ days: 0, late: true, deadline: day(-1) });
    expect(await ma(tra(hom, '1', {}, 'lap'))).toEqual([400, 'RETURN_EXPIRED']);
    await k.ok(luat('CN1', { return_days: 30 }));
    expect(await k.ok(tra(lau, '1', {}, 'lap'))).toMatchObject({ late: false, deadline: day(20) });
    await k.ok(luat('CN1'));
    expect(await xem(hom, Q1)).toMatchObject({ days: 3, late: false });
  });
});

describe('L2-TRA-DUYET đơn của cửa hàng khác', () => {
  it('cùng mã số thuế mới nhận; thiếu hoặc khác mã thì không ai duyệt bỏ qua được', async () => {
    const s = await ban('3');
    await k.ok(luat('CN1')); await k.ok(luat('CN2', { tax_code: '' }));
    expect(await ma(tra(s, '1', {}, 'ql', Q2))).toEqual([409, 'RETURN_OTHER_SHOP', 'TAX_CODE_MISSING']);
    await k.ok(luat('CN2', { tax_code: '0312345678', accept_other: false }));
    expect((await xem(s, Q2)).blocks).toMatchObject([{ code: 'RETURN_OTHER_SHOP', cause: 'OFF', approvable: true }]);
    expect(await ma(xin(s, '1', {}, 'ql', Q2))).toEqual([409, 'RETURN_OTHER_SHOP', 'TAX_CODE_DIFFERENT']);
    await k.ok(luat('CN2', { tax_code: '0101 243 150' }));
    expect(await xem(s, Q2)).toMatchObject({ blocks: [], sale_branch: 'CN1', lines: [{ name: `Hàng AO${k.RUN}`, unit: 'Chai' }] });
    const truoc = [await ton(K1), await ton(K2)];
    expect(await k.ok(tra(s, '1', {}, 'cn2', Q2))).toMatchObject({ quay: Q2, late: false, lines: [{ kho: K2 }] });
    expect([await ton(K1), await ton(K2)]).toEqual([truoc[0], truoc[1]! + 1]); // hàng về kho của nơi nhận
  });

  it('chi nhánh tắt nhận đơn ngoài: gửi yêu cầu, duyệt rồi trả được; duyệt quá hạn không mở được công tắc này', async () => {
    await k.ok(luat('CN1')); await k.ok(luat('CN2', { accept_other: false }));
    const s = await ban('3', 10);
    expect(await ma(tra(s, '1', { approval_note: 'cho trả' }, 'ql', Q2))).toEqual([409, 'RETURN_OTHER_SHOP', 'OFF']);
    const y: Row = await k.ok(xin(s, '1', {}, 'cn2', Q2));
    expect(y).toMatchObject({ cross_shop: true, late: true, branch: 'CN2', sale_branch: 'CN1' });
    await k.ok(quyet(y.request_id, true));
    expect(await ma(tra(s, '1', { approval_id: y.request_id }))).toEqual([400, 'RETURN_REQUEST_MISMATCH']); // duyệt cho CN2, lập ở CN1
    await k.ok(tra(s, '1', { approval_id: y.request_id }, 'cn2', Q2));
    await k.ok(luat('CN2')); // đang nhận: yêu cầu chỉ là quá hạn
    const z: Row = await k.ok(xin(s, '1', {}, 'cn2', Q2)); await k.ok(quyet(z.request_id, true));
    expect(z).toMatchObject({ cross_shop: false, late: true });
    await k.ok(luat('CN2', { accept_other: false }));
    expect(await ma(tra(s, '1', { approval_id: z.request_id }, 'cn2', Q2))).toEqual([409, 'RETURN_OTHER_SHOP', 'OFF']);
    await k.ok(luat('CN2'));
  });
  it('người theo chi nhánh: chỉ thấy, chỉ quyết yêu cầu nhận trả ở chi nhánh mình; danh sách lọc theo trạng thái và ngày gửi', async () => {
    const s = await ban('1', 10), y: Row = await k.ok(xin(s));
    const ds = async (ten: string, q = '') => ((await k.ok(k.goi(ten, 'GET', `/kiot/tra-hang/yeu-cau${q}`))).items as Row[]).map((r) => r.request_id);
    expect([(await ds('ql')).includes(y.request_id), (await ds('cn2')).includes(y.request_id), (await ds('khac')).length]).toEqual([true, false, 0]);
    expect((await quyet(y.request_id, true, '', 'cn2')).statusCode).toBe(403);
    expect((await k.goi('cn2', 'GET', `/kiot/tra-hang/chuan-bi?sale_no=${s.sale_no}&quay=${Q1}`)).statusCode).toBe(403);
    expect([(await ds('ql', '?status=pending')).includes(y.request_id), (await ds('ql', '?status=used')).includes(y.request_id), (await ds('ql', `?from=${day(0)}&to=${day(0)}`)).includes(y.request_id), (await ds('ql', `?from=${day(1)}`)).length, (await ds('ql', `?to=${day(-1)}`)).length]).toEqual([true, false, true, 0, 0]);
  });
});

describe('L2-TRA-DUYET hàng lỗi và hoá đơn mã số thuế', () => {
  it('hàng lỗi về kho hàng trả lại, hàng nguyên vẹn về kho bán; tiền hoàn như nhau; chưa khai kho thì không nhận hàng lỗi', async () => {
    const s = await ban('4');
    await k.ok(luat('CN1'));
    expect(await ma(tra(s, '1', { lines: dong('1', 'bad') }))).toEqual([400, 'RETURN_NO_BAD_KHO']);
    expect(await ma(luat('CN1', { bad_kho: K2 }))).toEqual([400, 'RETURN_BAD_KHO_SELLS']);
    await k.ok(luat('CN1', { bad_kho: LOI }));
    expect((await xem(s, Q1)).bad_kho).toBe(LOI);
    const truoc = [await ton(K1), await ton(LOI)];
    expect(await k.ok(tra(s, '1', { lines: dong('1', 'bad') }))).toMatchObject({ total: '100000', lines: [{ condition: 'bad', kho: LOI }] });
    expect([await ton(K1), await ton(LOI)]).toEqual([truoc[0], truoc[1]! + 1]);
    await k.ok(tra(s, '1', { lines: dong('1', 'good') }));
    expect([await ton(K1), await ton(LOI)]).toEqual([truoc[0]! + 1, truoc[1]! + 1]);
    expect(await ma(tra(s, '2', { lines: [...dong('1', 'good'), ...dong('1', 'bad')] }))).toEqual([400, 'RETURN_CONDITION']);
    expect(await pgq("SELECT sum(qty_base)::int AS q FROM kiot_stock_move WHERE tenant_id = $1 AND kho = $2 AND reason = 'sale_return'", [A, LOI])).toEqual([{ q: 1 }]);
    await pgq('INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, $2, $2, $3, $4, $5)', [A, `L${k.RUN}`, LOI, 'CN1', 'test']); // kho lỗi bị đem ra bán
    expect(await ma(tra(s, '1', { lines: dong('1', 'bad') }))).toEqual([400, 'RETURN_BAD_KHO_SELLS']);
    await pgq('UPDATE kiot_quay SET archived_at = now() WHERE tenant_id = $1 AND code = $2', [A, `L${k.RUN}`], true);
  });

  it('duyệt hàng lỗi thì phải trả đúng hàng lỗi; đổi hàng: hàng lỗi về kho hàng trả lại, đơn mới lấy từ kho bán', async () => {
    await k.ok(luat('CN1', { bad_kho: LOI }));
    const s = await ban('2', 10), y: Row = await k.ok(xin(s, '1', { lines: dong('1', 'bad') })); await k.ok(quyet(y.request_id, true));
    expect(await ma(tra(s, '1', { approval_id: y.request_id }))).toEqual([400, 'RETURN_REQUEST_MISMATCH']);
    const truoc = [await ton(K1), await ton(LOI)];
    const d: Row = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q1, return: { sale_no: s.sale_no, reason: 'hỏng', lines: dong('1', 'bad'), approval_id: y.request_id }, order: { lines: [{ line_key: '1', item_id: AO, qty: '2' }], payments: [{ method: 'TM', amount: '100000' }] } }));
    expect(d.return).toMatchObject({ refund_method: 'DOI_TRU', total: '100000', lines: [{ kho: LOI }] });
    expect([await ton(K1), await ton(LOI)]).toEqual([truoc[0]! - 2, truoc[1]! + 1]);
  });

  it('đơn đã lên hoá đơn có mã số thuế: quản lý không trả, không xin duyệt được; kế toán trả được; hoá đơn khách lẻ, hoá đơn bị từ chối thì trả như thường', async () => {
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
    const s = await ban('3', 10), le = await ban('1');
    await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { tax_code: MST, name: 'Công ty Mẫu', address: '1 phố Mẫu' } }));
    await k.ok(k.goi('tn', 'POST', `/kiot/hoa-don/don/${le.sale_id}/phat-hanh`, { buyer: { name: '' } }));
    expect((await xem(s, Q1)).blocks).toMatchObject([{ code: 'RETURN_TAX_INVOICE', approvable: false, message: expect.stringContaining(MST) }]);
    expect(await ma(tra(s, '1'))).toEqual([409, 'RETURN_TAX_INVOICE', 'TAX_CODE']);
    expect(await ma(xin(s))).toEqual([409, 'RETURN_TAX_INVOICE', 'TAX_CODE']);
    await k.ok(tra(le, '1'));
    expect((await xem(s, Q1, 'kt')).blocks).toEqual([]);
    const y: Row = await k.ok(xin(s, '1', {}, 'kt')); await k.ok(quyet(y.request_id, true)); // đơn này còn quá hạn: kế toán cũng qua yêu cầu do người khác duyệt
    await k.ok(tra(s, '1', { approval_id: y.request_id }, 'kt'));
    const doi = (state: string, uncertain: boolean) => pgq("UPDATE kiot_einvoice SET state = $3, uncertain = $4, next_step = 'none' WHERE tenant_id = $1 AND sale_id = (SELECT id FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2)", [A, s.sale_id, state, uncertain], true);
    await doi('issue_error', true); // chưa rõ đã phát hành chưa: coi như đã có
    expect((await xem(s, Q1)).blocks).toHaveLength(1);
    await doi('issue_error', false);
    expect((await xem(s, Q1)).blocks).toEqual([]);
  });

  it('khai luật: chỉ người sửa cấu hình, chi nhánh có thật, mã số thuế đúng số chữ số; nhật ký yêu cầu không sửa được', async () => {
    expect((await k.goi('duyet', 'PUT', '/kiot/cai-dat/tra-hang', { branch: 'CN1', tax_code: '', bad_kho: '', return_days: null, accept_other: true, reason: 'thử' })).statusCode).toBe(403);
    expect((await luat('CN9')).statusCode).toBe(404);
    expect(await ma(luat('CN1', { tax_code: '12345' }))).toEqual([400, 'TAX_CODE_INVALID']);
    expect((await luat('CN1', { return_days: 61 })).statusCode).toBe(400);
    expect(await k.ok(luat('CN1', { tax_code: '0101243150-001', return_days: 7 }))).toMatchObject({ branch: 'CN1', tax_code: '0101243150001', return_days: 7, by: 'ql' });
    expect(await k.ok(k.goi('cn2', 'GET', '/kiot/cai-dat/tra-hang'))).toMatchObject({ default_days: 3, items: [{ branch: 'CN2' }] });
    await expect(pgq('UPDATE kiot_yeu_cau_tra_nhat_ky SET note = $2 WHERE tenant_id = $1', [A, 'sửa'])).rejects.toThrow();
    await expect(pgq("UPDATE kiot_yeu_cau_tra SET decided_by = requested_by, decided_at = now(), status = 'approved' WHERE tenant_id = $1 AND status = 'pending'", [A])).rejects.toThrow(/nguoi_khac/);
  });
});
