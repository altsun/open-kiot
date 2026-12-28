// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:03 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — két phải có trừ tiền mặt chuyển khỏi quầy trong ca (NT-BH-123). HTTP thật trên PostgreSQL.
//   Số của ca đầu lấy ở open-ketoan@e387cf7f4:apps/api/test/nt-bh-123-ket-chuyen-tien-bh27.test.ts: đầu ca 5.000.000, nộp ngân hàng 5.000.000.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 965000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, Q1 = '', Q2 = '', Q3 = '', ITEM = '';
const P = '/kiot/quy/chuyen-tien';
const slip = (body: object) => k.goi('ql', 'POST', P, { from_code: 'CN1', to_code: 'HO', to_bank: 'VCB', amount: '1000000', ...body });
const edit = (p: { transfer_ref: string; version: number }, body: object) => k.goi('ql', 'POST', `${P}/sua`, { transfer_ref: p.transfer_ref, version: p.version, to_code: 'HO', to_bank: 'VCB', amount: '1000000', ...body });
const open = (quay: string, cash: string) => k.ok(k.goi('ql', 'POST', '/kiot/ca/mo', { quay, opening_cash: cash }));
const now = (quay: string) => k.ok(k.goi('ql', 'GET', `/kiot/ca?quay=${quay}`));
const close = (ca: string, counted: string) => k.ok(k.goi('ql', 'POST', '/kiot/ca/chot', { ca_id: ca, counted_cash: counted }));
const stored = async (ca: string) => (await pgq('SELECT expected_cash::text AS e, difference::text AS d, report FROM kiot_ca WHERE id = $1', [ca]))[0];
const cashes = (s: Record<string, any>) => [s.cash_transfer_out, s.cash_transfers.length, s.expected_cash];

beforeAll(async () => {
  k = await khung('kiotcact', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:quy-ke-toan', 'kiot:quy-ghi', 'kiot:quy-xem', 'kiot:ca-mo', 'kiot:ca-khoa'] } });
  [Q1, Q2, Q3] = ['X1', 'X2', 'X3'].map((x) => `${x}${k.RUN}`) as [string, string, string];
  await k.quay(A, Q1, `K${k.RUN}`, 'CN1');
  await k.quay(A, Q3, `K${k.RUN}`, 'CN2');
  const name = (code: string) => ({ code, name: `Tên ${code}` });
  await k.ok(k.goi('ql', 'PUT', '/kiot/quy/danh-muc', { branch: ['CN1', 'CN2', 'HO'].map(name), bank: [name('VCB'), name('ACB')], reason_payment: [name('CPCT')] }));
  ITEM = await k.hang('ql', `H${k.RUN}`, `K${k.RUN}`, '50');
}, 120_000);
afterAll(() => k?.dong());

describe('L3-CA-CHUYEN-TIEN két phải có trừ phiếu chuyển tiền', () => {
  it('nộp ngân hàng trước khi mở ca không trừ; nộp trong ca trừ đúng số; rút từ ngân hàng và tiền chi nhánh khác chuyển tới không đụng két', async () => {
    await k.ok(slip({ amount: '700000' }));
    const c = await open(Q1, '5000000');
    expect(cashes(c)).toEqual(['0', 0, '5000000']);
    await k.ban('ql', Q1, ITEM, [{ method: 'TM', amount: '100000' }]);
    const p = await k.ok(slip({ amount: '5000000' }));
    expect(p.quay).toBe(Q1);
    await k.ok(slip({ from_bank: 'ACB', amount: '900000' }));
    await k.ok(slip({ from_code: 'CN2', to_code: 'CN1', to_bank: '', amount: '400000' }));
    const s = await now(Q1);
    expect(s).toMatchObject({ cash_sales: '100000', cash_transfer_out: '5000000', expected_cash: '100000', cash_transfers: [{ transfer_ref: p.transfer_ref, transfer_no: p.transfer_no, amount: '5000000' }] });
    expect(await close(c.ca_id, '100000')).toMatchObject({ expected_cash: '100000', difference: '0', cash_transfer_out: '5000000' });
  });

  it('sửa phiếu khi ca còn mở thì két theo bản mới: đổi số tiền, đổi sang rút ngân hàng thì thôi trừ, đổi lại tiền mặt thì trừ lại', async () => {
    const c = await open(Q1, '3000000');
    let p = await k.ok(slip({ amount: '1000000' }));
    p = await k.ok(edit(p, { amount: '1200000' }));
    expect(cashes(await now(Q1))).toEqual(['1200000', 1, '1800000']);
    p = await k.ok(edit(p, { amount: '1200000', from_bank: 'ACB' }));
    expect(cashes(await now(Q1))).toEqual(['0', 0, '3000000']);
    p = await k.ok(edit(p, { amount: '1200000' }));
    expect(cashes(await now(Q1))).toEqual(['1200000', 1, '1800000']);
    p = await k.ok(edit(p, { amount: '1200000', from_code: 'CN2' }));
    expect(cashes(await now(Q1))).toEqual(['0', 0, '3000000']);
    await close(c.ca_id, '3000000');
  });

  it('ca đã chốt giữ nguyên số khi phiếu sửa sau đó; ca mở sau không trừ lại phiếu cũ', async () => {
    const c = await open(Q1, '2000000'), p = await k.ok(slip({ amount: '500000' }));
    await close(c.ca_id, '1500000');
    const before = await stored(c.ca_id), next = await open(Q1, '1500000');
    const q = await k.ok(edit(p, { amount: '600000' }));
    await k.ok(edit(q, { amount: '600000', from_bank: 'ACB' }));
    expect(await stored(c.ca_id)).toEqual(before);
    expect(before).toMatchObject({ e: '1500000.00', d: '0.00' });
    expect(cashes(await now(Q1))).toEqual(['0', 0, '1500000']);
    await close(next.ca_id, '1500000');
  });

  it('chi nhánh hai quầy cùng mở ca: không chọn quầy thì 400, chọn rồi chỉ két đó bị trừ; đổi quầy thì trừ chuyển sang két kia, không trừ hai lần', async () => {
    await k.quay(A, Q2, `K${k.RUN}`, 'CN1');
    const one = await open(Q1, '1000000'), two = await open(Q2, '1000000');
    const r = await slip({ amount: '300000' });
    expect([r.statusCode, r.body.includes('TILL_REQUIRED')]).toEqual([400, true]);
    expect((await slip({ amount: '300000', quay: Q3 })).body).toContain('TILL_NOT_IN_BRANCH');
    const p = await k.ok(slip({ amount: '300000', quay: Q2 }));
    expect([cashes(await now(Q1)), cashes(await now(Q2))]).toEqual([['0', 0, '1000000'], ['300000', 1, '700000']]);
    await k.ok(edit(p, { amount: '300000', quay: Q1 }));
    expect([cashes(await now(Q1)), cashes(await now(Q2))]).toEqual([['300000', 1, '700000'], ['0', 0, '1000000']]);
    await k.ok(slip({ from_bank: 'ACB', amount: '50000' }));
    await close(one.ca_id, '700000');
    await close(two.ca_id, '1000000');
    const f = await k.ok(k.goi('ql', 'GET', `${P}/form?chi_nhanh=CN1`));
    expect(f.tills.map((x: { code: string; branch: string; open: boolean }) => [x.code, x.branch, x.open])).toEqual([[Q1, 'CN1', false], [Q2, 'CN1', false], [Q3, 'CN2', false]]);
  });

  it('lập phiếu và chốt ca cùng lúc: phiếu hoặc nằm trong biên bản, hoặc không gắn vào ca đã chốt', async () => {
    for (let i = 0; i < 4; i++) {
      const c = await open(Q1, '1000000');
      const [p, r] = await Promise.all([k.ok(slip({ amount: '100000', quay: Q1 })), close(c.ca_id, '1000000')]);
      const [row] = await pgq('SELECT ca_id::text AS ca FROM kiot_quy_chuyen WHERE transfer_ref = $1', [p.transfer_ref]);
      expect(r.cash_transfers.some((x: { transfer_ref: string }) => x.transfer_ref === p.transfer_ref)).toBe(row!.ca === c.ca_id);
    }
  });
});
