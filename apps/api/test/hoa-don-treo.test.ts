// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:59 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — nhà cung cấp hoá đơn treo: vòng nền vẫn xong, cửa hàng khác vẫn chạy, không phát hành lần hai. Nhà cung cấp GIẢ LẬP; PostgreSQL thử là thật.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_500_000 + (Date.now() % 9000), B = A + 10000, HAN = 150;
let k: Awaited<ReturnType<typeof khung>>;
let HD: typeof import('../src/hoa-don/gui.js'), NCC: typeof import('../src/hoa-don/nha-cung-cap.js');
const AO: Record<string, string> = {}, treo = () => new Promise<never>(() => {});
type P = ReturnType<typeof import('../src/hoa-don/nha-cung-cap.js').simulatedProvider>;
/** Bán một đơn rồi bấm phát hành; trả mã đơn. */
const lap = async (ten: 'a' | 'b'): Promise<string> => {
  const s = await k.ok(k.goi(ten, 'POST', '/kiot/ban-hang', { quay: `TR${ten.toUpperCase()}${k.RUN}`, lines: [{ line_key: '1', item_id: AO[ten], qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] }));
  await k.ok(k.goi(ten, 'POST', `/kiot/hoa-don/don/${s.sale_id}/phat-hanh`, { buyer: { name: '' } }));
  return s.sale_id;
};
const xem = (ten: string, id: string) => k.ok(k.goi(ten, 'GET', `/kiot/hoa-don/don/${id}`));
/** Một vòng nền: cửa hàng A dùng nhà cung cấp hỏng theo ý, B chạy bình thường, cửa hàng của tệp test khác bỏ qua. */
const vong = async (hongA: Partial<P>) => {
  await pgq("UPDATE kiot_einvoice SET next_at = '2000-01-01' WHERE tenant_id = ANY($1::bigint[]) AND next_step <> 'none'", [[A, B]]);
  await HD.issueRound((t) => (t === String(A) ? { ...NCC.simulatedProvider(t), ...hongA } : t === String(B) ? NCC.simulatedProvider(t) : null), HAN);
};

beforeAll(async () => {
  k = await khung('kiottreo', { a: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, b: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  HD = await import('../src/hoa-don/gui.js'); NCC = await import('../src/hoa-don/nha-cung-cap.js');
  for (const [ten, tenant] of [['a', A], ['b', B]] as const) {
    await k.quay(tenant, `TR${ten.toUpperCase()}${k.RUN}`, `KT${ten.toUpperCase()}${k.RUN}`, 'CN1');
    AO[ten] = await k.hang(ten, `AO${k.RUN}`, `KT${ten.toUpperCase()}${k.RUN}`, '1000');
    await k.ok(k.goi(ten, 'PUT', '/kiot/cai-dat/hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' }));
  }
});
afterAll(() => k?.dong());

it('phát hành treo: vòng nền vẫn xong, mỗi vòng chỉ treo một lời gọi, cửa hàng khác ra hoá đơn; lượt sau tra trước', async () => {
  const a = [await lap('a'), await lap('a')], b = await lap('b');
  let goi = 0;
  await vong({ issue: async (r) => { goi++; await NCC.simulatedProvider(String(A)).issue(r); return treo(); } }); // đã tạo ở nhà cung cấp nhưng không trả lời
  expect([goi, (await xem('b', b)).state]).toEqual([1, 'done']);
  const truoc = await Promise.all(a.map((x) => xem('a', x)));
  expect(truoc.map((x) => x.state)).toEqual(['queued', 'queued']);
  expect(truoc.filter((x) => x.message.includes('không trả lời')).length).toBe(1);
  await vong({}); await vong({});
  expect((await Promise.all(a.map((x) => xem('a', x)))).map((x) => x.state)).toEqual(['done', 'done']);
  expect(await pgq('SELECT 1 FROM kiot_einvoice_gia_lap WHERE tenant_id = $1', [A])).toHaveLength(2); // tờ bị treo không phát hành lần hai
});

it('tra hoặc gửi cơ quan thuế treo cũng vậy: vòng vẫn xong, chưa tra được thì chưa phát hành', async () => {
  const a = await lap('a');
  let phat = 0;
  const issue = async () => { phat++; throw new Error('mất mạng'); };
  await vong({ issue }); await vong({ issue, find: treo });
  expect([phat, (await xem('a', a)).state]).toEqual([1, 'queued']);
  const b = await lap('b');
  await vong({ sendTax: treo });
  expect([(await xem('a', a)).state, (await xem('b', b)).state]).toEqual(['issued', 'done']);
  await vong({});
  expect((await xem('a', a)).state).toBe('done');
});

it('hai lời gọi hết hạn trong một lượt vẫn ngắn hơn hẳn hạn giữ việc', async () => {
  const { LEASE_MS } = await import('../src/hoa-don/ghi.js');
  expect(HD.CALL_TIMEOUT_MS * 2).toBeLessThan(LEASE_MS / 2);
});
