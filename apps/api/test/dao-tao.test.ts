// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — bài đào tạo qua API thật trên PostgreSQL: thứ tự, bài tắt, mã video, liên kết nguy hiểm, quyền, cửa hàng khác.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_390_000 + (Date.now() % 9000), B = A + 10_000;
let k: Awaited<ReturnType<typeof khung>>;
const P = '/kiot/dao-tao', doc = async (ten = 'tn'): Promise<Row[]> => (await k.ok(k.goi(ten, 'GET', P))).items;
const bai = (code: string, them: Row = {}, hoc: Row = {}) => ({ code, title: `Bài ${code}`, tabs: [{ title: 'Mở đầu', lessons: [{ title: 'Chào khách', ...hoc }] }], ...them });
const ghi = (body: Row, ten = 'ql') => k.goi(ten, 'PUT', P, body);

beforeAll(async () => { k = await khung('kiotdt', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' }, la: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-xem'] } }); });
afterAll(() => k?.dong());

describe('L4-DAO-TAO bài đào tạo nhân viên', () => {
  it('chưa có bài thì danh sách rỗng; bài đang bật xếp theo thứ tự rồi mã, bài tắt không hiện; ghi lại cùng mã là sửa', async () => {
    expect(await doc()).toEqual([]);
    for (const [c, o] of [['B', { sort_order: 1 }], ['A', { sort_order: 1 }], ['C', { sort_order: 0 }], ['TAT', { active: false }]] as const) expect(await k.ok(ghi(bai(c, o)))).toEqual({ code: c, created: true });
    expect((await doc()).map((x) => x.code)).toEqual(['C', 'A', 'B']);
    expect(await k.ok(ghi(bai('C', { title: 'Tên mới', type: 'Nội quy', sort_order: 5 })))).toEqual({ code: 'C', created: false });
    expect((await doc()).map((x) => [x.code, x.title, x.type])).toEqual([['A', 'Bài A', ''], ['B', 'Bài B', ''], ['C', 'Tên mới', 'Nội quy']]);
  });
  it('mã video lấy được từ cả hai dạng liên kết YouTube; bài học trả đủ mô tả, câu hỏi, tài liệu', async () => {
    const them = { description: 'Dòng một\nDòng hai', faqs: [{ question: 'Hỏi?', answer: 'Đáp.' }], resources: [{ title: 'Sổ tay', type: 'PDF', url: 'https://vi-du.test/so-tay.pdf' }] };
    const ma = async (youtube_url: string) => { await k.ok(ghi(bai('A', {}, { youtube_url, ...them }))); return (await doc()).find((x) => x.code === 'A')!.tabs[0].lessons[0]; };
    expect(await ma('https://www.youtube.com/watch?app=x&v=abcDEF12345&t=1')).toEqual({ title: 'Chào khách', youtube_id: 'abcDEF12345', ...them });
    expect((await ma('https://youtu.be/abc_EF-2345?si=x')).youtube_id).toBe('abc_EF-2345');
    expect((await ma('')).youtube_id).toBe('');
  });
  it('liên kết không phải http(s), video không nhận ra, bài không có chủ đề đều bị từ chối và bài cũ giữ nguyên', async () => {
    const truoc = await doc(), sai = [bai('A', {}, { resources: [{ title: 'x', url: 'javascript:alert(1)' }] }), bai('A', {}, { youtube_url: 'https://vi-du.test/v' }), bai('A', {}, { youtube_url: 'https://youtu.be/a"b' }), bai('A', { tabs: [] }), bai('mã sai')];
    for (const x of sai) expect((await ghi(x)).statusCode, JSON.stringify(x)).toBe(400);
    expect(await doc()).toEqual(truoc);
  });
  it('soạn bài: thấy cả bài đang ẩn với liên kết gốc; hai người cùng sửa thì người lưu sau bị báo, bài mới trùng mã cũng báo, không ghi đè; chỉ người sửa được cấu hình', async () => {
    const soan = async (): Promise<Row[]> => (await k.ok(k.goi('ql', 'GET', `${P}/soan`))).items, mot = async (c: string) => (await soan()).find((x) => x.code === c)!;
    await k.ok(ghi(bai('SOAN', { active: false, sort_order: 7, type: 'Nhóm', based_on: '' }, { youtube_url: 'https://youtu.be/abcDEF12345' })));
    const cu = await mot('SOAN');
    expect(cu).toMatchObject({ title: 'Bài SOAN', type: 'Nhóm', sort_order: 7, active: false, tabs: [{ title: 'Mở đầu', lessons: [{ title: 'Chào khách', youtube_url: 'https://youtu.be/abcDEF12345', faqs: [], resources: [] }] }] });
    expect((await doc()).some((x) => x.code === 'SOAN')).toBe(false);
    await k.ok(ghi(bai('SOAN', { title: 'Người thứ nhất', active: true, based_on: cu.version })));
    const ma = async (body: Row) => { const r = await ghi(body); return [r.statusCode, r.json().error?.details?.code]; };
    expect(await ma(bai('SOAN', { title: 'Người thứ hai', based_on: cu.version }))).toEqual([409, 'TRAINING_CHANGED']);
    expect(await ma(bai('SOAN', { title: 'Trùng mã', based_on: '' }))).toEqual([409, 'TRAINING_EXISTS']);
    const moi = await mot('SOAN');
    expect([moi.title, moi.active, moi.version === cu.version]).toEqual(['Người thứ nhất', true, false]);
    const dua = await Promise.all(['A1', 'A2'].map((title) => ma(bai('SOAN', { title, based_on: moi.version }))));
    expect(dua.map((x) => x[0]).sort()).toEqual([200, 409]);
    expect([(await k.goi('tn', 'GET', `${P}/soan`)).statusCode, (await k.goi('khac', 'GET', `${P}/soan`)).statusCode]).toEqual([403, 403]);
  });
  it('thu ngân đọc được nhưng không ghi được; thiếu quyền xem thì 403; cửa hàng khác không thấy', async () => {
    expect([(await ghi(bai('A'), 'tn')).statusCode, (await k.goi('la', 'GET', P)).statusCode]).toEqual([403, 403]);
    expect(await doc('khac')).toEqual([]);
  });
});
