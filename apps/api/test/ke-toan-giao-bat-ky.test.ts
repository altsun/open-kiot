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
const CANCEL_FAULTS: Fault[] = ['ok', 'chet-truoc', 'chet-sau', '500-truoc'];
const FAULTS: Fault[] = ['ok', 'chet-truoc', 'chet-sau', '500-truoc', '500-sau', '429', 'cut', 'thieu-dong', 'cham', 'cho-duyet'];
/** mulberry32: lặp lại được theo hạt giống. */
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan;
let A: Shop;
let allVoided: string[] = [];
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
  // còn đang huỷ thì phải còn việc: không dòng nào được nằm im khi chưa biết Kế toán đã huỷ hay chưa
  for (const d of await deliveries(A.tenant)) if (d.cancel_requested_at && d.status !== 'cancelled') expect(['cancel', 'lookup'], `${where}: ${d.doc_ref} đang huỷ mà hết việc`).toContain(d.next_step);
  // bản sao trên đơn cũng không được nói khác hàng đợi
  for (const s of await q<{ doc_ref: string }>(`SELECT doc_ref FROM kiot_sale WHERE tenant_id = $1 AND accounting_status = 'posted'`, [A.tenant])) expect(fake.docs.get(s.doc_ref)?.status, `${where}: đơn ${s.doc_ref} hiện posted`).toBe('posted');
}

describe('P4-2 tính chất: gửi lặp không ghi trùng', () => {
  it.each(Array.from({ length: ROUNDS }, (_, i) => SEED + i))('hạt giống %i', async (seed) => {
    const rnd = rng(seed);
    const waiting: { ref: string; waiting: string }[] = [], paid: string[] = [], voided: string[] = [];
    /** Đơn chờ tiền: tiền về hoặc huỷ vào lúc ngẫu nhiên. */
    const close = async (o: { ref: string; waiting: string }) => { if (rnd() < 0.5) { await A.qrPaid(o.ref, o.waiting); paid.push(o.ref); } else { await A.voidSale(o.ref); voided.push(o.ref); } };
    fake.slowMs = 250;
    for (let i = 0; i < STEPS; i++) {
      const x = rnd();
      if (x < 0.35) { const s = await A.sell('2'); if (rnd() < 0.5) await A.giveBack(s.no, '1'); }
      else if (x < 0.6) waiting.push(await A.sellQr(rnd() < 0.5 ? '8000' : '0'));
      if (waiting.length && rnd() < 0.4) await close(waiting.shift()!);
      if (rnd() < 0.8) await pump(A.tenant);
      fake.approval = rnd() < 0.5;
      fake.cancelFaults = Array.from({ length: 3 }, () => CANCEL_FAULTS[Math.floor(rnd() * CANCEL_FAULTS.length)]!);
      fake.faults = Array.from({ length: 3 }, () => FAULTS[Math.floor(rnd() * FAULTS.length)]!);
      await skipWait(A.tenant);
      const workers = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => run(120));
      // có lúc coi như worker chết: khoá việc hết hạn khi lần gọi còn treo
      if (rnd() < 0.4) await q(`UPDATE kiot_accounting_delivery SET lease_until = now() - interval '1 second' 
        WHERE id IN (SELECT id FROM kiot_accounting_delivery WHERE tenant_id = $1 AND lease_until IS NOT NULL ORDER BY id FOR UPDATE)`, [A.tenant]);
      await Promise.all([...workers, run(120)]);
      await invariants(`seed ${seed} bước ${i}`);
    }
    const working = (async () => { for (let i = 0; i < 3; i++) await run(120); })(); // huỷ / tiền về xen với lần gửi đang đi
    for (const o of waiting) await close(o);
    await working;
    fake.faults = []; fake.cancelFaults = [];
    for (let i = 0; i < 10; i++) {
      // người ở Kế toán duyệt: chứng từ chờ ghi thì ghi, đề xuất huỷ thì huỷ
      for (const r of fake.docs.values()) if (r.status === 'pending') r.status = r.cancelRequested ? 'cancelled' : 'posted';
      await pump(A.tenant); await skipWait(A.tenant); await run(5_000);
    }
    await invariants(`seed ${seed} cuối`);
    const rows = await deliveries(A.tenant);
    for (const ref of voided) expect([rows.find((d) => d.doc_ref === ref)?.status, fake.docs.get(ref)?.status ?? 'cancelled'], `seed ${seed}: đơn huỷ ${ref}`).toEqual(['cancelled', 'cancelled']);
    for (const ref of paid) expect(fake.docs.get(ref.replace('kiot.sale:', 'kiot.qr_receipt:'))?.status, `seed ${seed}: tiền về ${ref}`).toBe('posted');
    const gone = new Set(allVoided = [...allVoided, ...voided]);
    expect(rows.filter((d) => d.status !== 'posted' && !gone.has(d.doc_ref)).map((d) => [d.doc_ref, d.status, d.code])).toEqual([]);
    expect([...fake.docs.keys()].every((k) => rows.some((d) => d.doc_ref === k))).toBe(true);
    expect(rows.filter((d) => !fake.docs.has(d.doc_ref) && !gone.has(d.doc_ref))).toEqual([]);
  });
});
