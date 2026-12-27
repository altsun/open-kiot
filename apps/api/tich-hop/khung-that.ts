// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:00 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — khung của bộ tích hợp với Open Kế toán thật, tách khỏi ke-toan-that.test.ts: hỏi thẳng Kế toán, và cầu HTTP cắt trả lời theo ý test.
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { expect } from 'vitest';

const URL_THAT = process.env.KETOAN_THAT_URL ?? '';
export const KEY = process.env.KETOAN_THAT_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(URL_THAT) || !KEY) throw new Error('Cần KETOAN_THAT_URL=http://127.0.0.1:<cổng> và KETOAN_THAT_KEY; chỉ chạy với bản Kế toán dựng riêng trên máy này');

/** Hỏi thẳng Kế toán, không qua mã của Kiot. */
export const ask = async (path: string, body?: unknown) => {
  const r = await fetch(`${URL_THAT}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-api-key': KEY, 'content-type': 'application/json', 'idempotency-key': randomBytes(8).toString('hex') }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json() as { data: unknown };
  expect(r.status, JSON.stringify(j)).toBe(200);
  return j.data;
};
export interface Row { id: string; docKey: string; version: number; docNo: string; docType: string; status: string; total: number; errorMessage: string | null }
export interface Entry { id: string; docNo: string; total: number; status: string; sourceDocumentId: string; isReversal: boolean }
export const docsOf = async (ref: string) => (await ask(`/documents?search=${encodeURIComponent(ref)}`) as Row[]).filter((d) => d.docKey === ref);
export const entriesOf = async (d: Row) => (await ask(`/ledger/entries?pageSize=50&search=${encodeURIComponent(d.docNo)}`) as Entry[]).filter((e) => e.sourceDocumentId === d.id);
/** Người ở Kế toán duyệt ghi sổ (chế độ mặc định là chờ duyệt). */
export const approve = (d: Row) => ask('/documents/post', { ids: [d.id] });
/** Nợ − Có của các tài khoản bắt đầu bằng `account` trong bút toán của chứng từ. */
export async function balance(d: Row, account: string): Promise<number> {
  let n = 0;
  for (const e of await entriesOf(d)) for (const l of (await ask(`/ledger/entries/${e.id}`) as { lines: { accountCode: string; debit: number; credit: number }[] }).lines) if (l.accountCode.startsWith(account)) n += l.debit - l.credit;
  return n;
}

/** Cầu tới Kế toán thật; `cut` = số lần POST kế tiếp mà Kế toán đã trả lời xong nhưng Kiot không nhận được. */
export async function openBridge() {
  const b = { url: '', cut: 0, forwarded: 0, close: () => { server.closeAllConnections(); server.close(); } };
  const server = createServer((q, s) => {
    const up = httpRequest(URL_THAT + q.url, { method: q.method, headers: { ...q.headers, host: new URL(URL_THAT).host } }, (r) => {
      b.forwarded++;
      if (q.method === 'POST' && b.cut > 0) { b.cut--; r.resume(); r.on('end', () => s.destroy()); return; }
      s.writeHead(r.statusCode ?? 502, r.headers); r.pipe(s);
    });
    up.on('error', () => s.destroy());
    q.pipe(up);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  b.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return b;
}
