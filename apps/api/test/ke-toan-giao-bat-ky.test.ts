// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:45 AM Johnny Chu - Chu Hoàng Anh] P4-2 — tính chất: thứ tự lỗi NGẪU NHIÊN nào, nhiều worker, worker chết, đơn mới xen giữa ⇒ mỗi docKey@version tạo đúng một chứng từ, một nội dung;
//   posted ở Kiot thì đầu kia phải có thật; hết lỗi thì mọi chứng từ tới nơi. PostgreSQL và HTTP thật, đầu Kế toán giả. Hạt giống in ra khi hỏng để chạy lại (KIOT_SEED).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeKetoan, type Fault } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const SEED = Number(process.env.KIOT_SEED ?? Date.now() % 1_000_000);
const ROUNDS = Number(process.env.KIOT_ROUNDS ?? 3), STEPS = 12;
const FAULTS: Fault[] = ['ok', 'chet-truoc', 'chet-sau', '500-truoc', '500-sau', '429', 'cut', 'thieu-dong', 'cham', 'cho-duyet'];
/** mulberry32: lặp lại được theo hạt giống. */
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan;
let A: Shop;
let run: (timeoutMs: number) => Promise<unknown>;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotp', [1_400_000 + (Date.now() % 9000)]);
  [A] = env.shops as [Shop];
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_ngau_nhien_000000');
  const { deliverShop } = await import('../src/ke-toan/gui.js');
  const { KetoanApiAdapter } = await import('../src/ke-toan/http.js');
  run = (timeoutMs) => deliverShop(A.tenant, (c) => new KetoanApiAdapter({ ...c, timeoutMs }));
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });

async function invariants(where: string): Promise<void> {
  for (const [id, n] of fake.created) expect(n, `${where}: ${id} tạo ${n} lần`).toBe(1);
  for (const [id, b] of fake.bodies) expect(b.size, `${where}: ${id} có ${b.size} nội dung`).toBe(1);
  for (const d of await deliveries(A.tenant)) if (d.status === 'posted') expect(fake.docs.get(d.doc_ref)?.status, `${where}: ${d.doc_ref} báo posted`).toBe('posted');
}

describe('P4-2 tính chất: gửi lặp không ghi trùng', () => {
  it.each(Array.from({ length: ROUNDS }, (_, i) => SEED + i))('hạt giống %i', async (seed) => {
    const rnd = rng(seed);
    fake.slowMs = 250;
    for (let i = 0; i < STEPS; i++) {
      const x = rnd();
      if (x < 0.35) { const s = await A.sell('2'); if (rnd() < 0.5) await A.giveBack(s.no, '1'); }
      await pump(A.tenant);
      fake.faults = Array.from({ length: 3 }, () => FAULTS[Math.floor(rnd() * FAULTS.length)]!);
      await skipWait(A.tenant);
      const workers = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => run(120));
      // có lúc coi như worker chết: khoá việc hết hạn khi lần gọi còn treo
      if (rnd() < 0.4) await q(`UPDATE kiot_accounting_delivery SET lease_until = now() - interval '1 second' 
        WHERE id IN (SELECT id FROM kiot_accounting_delivery WHERE tenant_id = $1 AND lease_until IS NOT NULL ORDER BY id FOR UPDATE)`, [A.tenant]);
      await Promise.all([...workers, run(120)]);
      await invariants(`seed ${seed} bước ${i}`);
    }
    fake.faults = [];
    for (let i = 0; i < 6; i++) {
      for (const r of fake.docs.values()) if (r.status === 'pending') r.status = 'posted';
      await pump(A.tenant); await skipWait(A.tenant); await run(5_000);
    }
    await invariants(`seed ${seed} cuối`);
    const rows = await deliveries(A.tenant);
    expect(rows.filter((d) => d.status !== 'posted').map((d) => [d.doc_ref, d.status, d.code])).toEqual([]);
    expect(fake.docs.size).toBe(rows.length);
  });
});
