// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — cấu hình nhận tiền QR qua API thật trên PostgreSQL thử: gửi, bổ sung, gửi lại, xem ảnh, tổng hợp, duyệt, yêu cầu gửi lại, phạm vi chi nhánh.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_230_000 + (Date.now() % 9000), B = A + 10_000, kho = mkdtempSync(join(tmpdir(), 'kiot-qr-'));
process.env.DATA_DIR = kho;
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q1 = '', Q2 = '', Q3 = '';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
const anh = (chu: string, file_name = 'anh.png') => ({ file_name, data: Buffer.concat([PNG, Buffer.from(chu)]).toString('base64') });
const du = (o: Row = {}): Row => ({ submitter_name: 'Người thử', contact_phone: '0900 000 001', submitter_role: 'Thu ngân', qr_image: anh('qr1'), bill_image: anh('bill1'), confirm: true, ...o });
const guiThu = (quay: string, o: Row, ten = 'tn') => k.goi(ten, 'POST', '/kiot/cau-hinh-qr', { quay, ...o });
const gui = (quay: string, o: Row = du()): Promise<Row> => k.ok(guiThu(quay, o));
const xem = (quay: string, ten = 'tn'): Promise<Row> => k.ok(k.goi(ten, 'GET', `/kiot/cau-hinh-qr?quay=${quay}`));
const hinh = async (id: string, which: string, ten = 'tn'): Promise<string> => Buffer.from((await k.ok(k.goi(ten, 'GET', `/kiot/cau-hinh-qr/${id}/anh?which=${which}`))).data, 'base64').subarray(8).toString();
const duyetThu = (c: Row, status: string, note = '', ten = 'ql') => k.goi(ten, 'POST', `/kiot/cau-hinh-qr/${c.id}/duyet`, { status, note, submit_count: c.submit_count });
const tong = async (ten = 'ql'): Promise<Row[]> => (await k.ok(k.goi(ten, 'GET', '/kiot/cau-hinh-qr/tong-hop'))).shops;
const ma = async (r: ReturnType<typeof guiThu>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? x.json().error?.code ?? '']; };

beforeAll(async () => {
  k = await khung('kiotqrc', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] },
    ql2: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'], branchScope: ['CN2'] }, la: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  [Q1, Q2, Q3] = [`QA${k.RUN}`, `QB${k.RUN}`, `QC${k.RUN}`];
  await k.quay(A, Q1, `K1${k.RUN}`, 'CN1'); await k.quay(A, Q2, `K2${k.RUN}`, 'CN2'); await k.quay(A, Q3, `K3${k.RUN}`, 'CN3'); await k.quay(B, `L${k.RUN}`, 'K', 'CN1');
});
afterAll(async () => { await k?.dong(); rmSync(kho, { recursive: true, force: true }); });

describe('L2-QR-CH cấu hình nhận tiền QR', () => {
  it('cửa hàng mới: nêu đủ thứ còn thiếu; gửi thiếu, chưa cam kết, sai ảnh, ngân hàng lạ thì không lưu gì', async () => {
    const x = await xem(Q1);
    expect([x.branch, x.config, x.configured, x.missing, x.banks.length]).toEqual(['CN1', null, false, ['qr_image', 'bill_image', 'submitter_name', 'contact_phone', 'submitter_role'], 41]);
    const thieu = await guiThu(Q1, { submitter_name: 'A', confirm: true });
    expect([thieu.statusCode, thieu.json().error.message]).toEqual([400, 'Còn thiếu: ảnh mã QR, ảnh phiếu bán hàng, số điện thoại người điền, chức vụ tại cửa hàng.']);
    expect([await ma(guiThu(Q1, du({ confirm: false }))), await ma(guiThu(Q1, du({ bank_bin: '123456' }))), await ma(guiThu(Q1, du({ bill_image: { file_name: 'a.png', data: Buffer.from('%PDF-1.7').toString('base64') } })))])
      .toEqual([[400, 'QR_NOT_CONFIRMED'], [400, 'QR_BANK'], [400, 'QR_IMAGE']]);
    expect((await xem(Q1)).config).toBeNull();
  });

  it('gửi đủ rồi bổ sung: ảnh cũ giữ nguyên nếu không chọn lại, ảnh mới thay đúng ảnh đó; mỗi lần gửi lại quay về chờ duyệt', async () => {
    const a = await gui(Q1, du({ bank_bin: '970415', account_number: '1020-3040 50', account_holder: 'CUA HANG THU', shop_note: 'dòng 1\ndòng 2' }));
    expect(a).toMatchObject({ branch: 'CN1', has_qr: true, has_bill: true, contact_phone: '0900000001', bank_code: 'ICB', bank_name: 'VietinBank', account_number: '1020304050', status: 'pending', submit_count: 1, shop_note: 'dòng 1\ndòng 2' });
    expect([await hinh(a.id, 'qr_image'), await hinh(a.id, 'bill_image')]).toEqual(['qr1', 'bill1']);
    expect((await k.ok(duyetThu(a, 'approved', 'đã đấu nối'))).status).toBe('approved');
    const { qr_image: _q, bill_image: _b, ...chu } = du({ submitter_name: 'Người khác' }), b = await gui(Q1, { ...chu, bill_image: anh('bill2') });
    expect(b).toMatchObject({ id: a.id, submitter_name: 'Người khác', status: 'pending', submit_count: 2, reviewed_at: null, bank_bin: '' });
    expect([await hinh(a.id, 'qr_image'), await hinh(a.id, 'bill_image')]).toEqual(['qr1', 'bill2']);
    expect(await pgq('SELECT kind, archived_at IS NOT NULL AS go FROM document_attachments WHERE tenant_id = $1 AND doc_ref = $2 ORDER BY id', [A, `kiot.qr-config:${a.id}`]))
      .toEqual([{ kind: 'qr-image', go: false }, { kind: 'bill-image', go: true }, { kind: 'bill-image', go: false }]);
    expect(await xem(Q1)).toMatchObject({ configured: true, missing: [] });
  });

  it('duyệt: yêu cầu gửi lại phải có ghi chú; bản đang xem đã cũ thì phải tải lại; thu ngân không duyệt được', async () => {
    const c = await gui(Q2);
    expect(await ma(duyetThu(c, 'rejected'))).toEqual([400, 'QR_NOTE_REQUIRED']);
    expect((await duyetThu(c, 'approved', '', 'tn')).statusCode).toBe(403);
    expect(await k.ok(duyetThu(c, 'rejected', 'Ảnh QR mờ'))).toMatchObject({ status: 'rejected', admin_note: 'Ảnh QR mờ', reviewed_by_name: 'ql' });
    expect((await xem(Q2)).config).toMatchObject({ status: 'rejected', admin_note: 'Ảnh QR mờ' });
    const moi = await gui(Q2, du({ qr_image: anh('rõ hơn') }));
    expect([moi.status, moi.admin_note]).toEqual(['pending', 'Ảnh QR mờ']);
    expect(await ma(duyetThu(c, 'approved'))).toEqual([409, 'QR_RESUBMITTED']);
    expect((await k.ok(duyetThu(moi, 'approved'))).status).toBe('approved');
  });

  it('tổng hợp: có cả cửa hàng chưa gửi, nhóm theo tình trạng; dữ liệu cũ thiếu ảnh thì không đồng ý được', async () => {
    await pgq("INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, submitted_by) VALUES ($1, 'CU', 'x', 'x', '0', 'pos')", [A]);
    const ds = await tong();
    expect(ds.map((s) => [s.branch, s.groups, s.config?.submit_count ?? 0])).toEqual([['CN1', ['full'], 2], ['CN2', ['full', 'approved'], 2], ['CN3', ['missing'], 0], ['CU', ['no_qr', 'no_bill'], 1]]);
    expect(ds[0]!.counters).toEqual([`${Q1} · Quầy`]);
    expect(await ma(duyetThu(ds[3]!.config, 'approved'))).toEqual([409, 'QR_MISSING']);
    expect((await k.goi('tn', 'GET', '/kiot/cau-hinh-qr/tong-hop')).statusCode).toBe(403);
  });

  it('phạm vi: chi nhánh khác, đơn vị khác không xem, không gửi, không duyệt, không tải ảnh được', async () => {
    const c = (await xem(Q1)).config;
    expect([(await k.goi('tn2', 'GET', `/kiot/cau-hinh-qr?quay=${Q1}`)).statusCode, (await guiThu(Q1, du(), 'tn2')).statusCode, (await k.goi('tn2', 'GET', `/kiot/cau-hinh-qr/${c.id}/anh?which=qr_image`)).statusCode, (await duyetThu(c, 'approved', '', 'ql2')).statusCode]).toEqual([403, 403, 403, 403]);
    expect([(await k.goi('la', 'GET', `/kiot/cau-hinh-qr/${c.id}/anh?which=qr_image`)).statusCode, (await duyetThu(c, 'approved', '', 'la')).statusCode]).toEqual([404, 404]);
    expect([(await tong('ql2')).map((s) => s.branch), (await tong('la')).map((s) => [s.branch, s.config])]).toEqual([['CN2'], [['CN1', null]]]);
  });

  it('sáu máy cùng gửi lần đầu: một cấu hình, đủ sáu lần gửi, ảnh đang dùng là của bản sau', async () => {
    const r = await Promise.all(['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((c) => gui(Q3, du({ submitter_name: c, qr_image: anh(c) })))), c = (await xem(Q3)).config;
    expect([r.map((x) => x.submit_count).sort(), c.submit_count, new Set(r.map((x) => x.id)).size, await hinh(c.id, 'qr_image')]).toEqual([[1, 2, 3, 4, 5, 6], 6, 1, c.submitter_name]);
    // bản sau thấy ảnh của bản trước nên gỡ đủ: chỉ còn đúng một ảnh mã QR, một ảnh phiếu đang dùng
    expect(await pgq("SELECT kind, count(*)::int AS n FROM document_attachments WHERE tenant_id = $1 AND doc_ref = $2 AND archived_at IS NULL GROUP BY kind ORDER BY kind", [A, `kiot.qr-config:${c.id}`])).toEqual([{ kind: 'bill-image', n: 1 }, { kind: 'qr-image', n: 1 }]);
  });
});
