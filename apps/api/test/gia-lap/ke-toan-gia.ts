// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:43 AM Johnny Chu - Chu Hoàng Anh] P4-2 — máy chủ Kế toán GIẢ (HTTP thật, đầu kia giả): hỏng theo kịch bản. Không phải tích hợp thật.
//   Khử trùng theo docKey + version như cửa nạp thật; ghi lại mọi nội dung nhận được để test soi gửi lặp có đúng một bản hay không.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { canonicalJson } from '@bizcity/platform/core/sync-wire'; // cột jsonb đổi thứ tự khoá: so nội dung, không so chuỗi
import { FakeMoneyLedger, type MoneyDoc } from './so-tien-gia.js';

/** Kịch bản cho MỘT lần gọi. `*-sau` = đã ghi chứng từ rồi mới hỏng; `*-truoc` = hỏng khi chưa ghi. */
export type Fault = 'ok' | 'chet-truoc' | 'chet-sau' | '500-truoc' | '500-sau' | '409' | '429' | '401' | 'cut' | 'thieu-dong' | 'cham' | 'cho-duyet';
interface Doc { docKey: string; version: number; docType: string; docNo: string; docDate: string; branchCode: string; totals: { total: number } }
interface Row { version: number; status: string; type: string; docNo: string; date: string; total: number; cancelRequested?: boolean; error?: string }

export class FakeKetoan {
  readonly docs = new Map<string, Row>();
  /** Số lần tạo dòng mới theo docKey@version. */
  readonly created = new Map<string, number>();
  /** Các nội dung khác nhau đã nhận theo docKey@version. */
  readonly bodies = new Map<string, Set<string>>();
  readonly keys = new Set<string>();
  /** Tiền đã ghi, theo luật một lần thu ghi một lần. */
  readonly money = new FakeMoneyLedger((k) => { const s = this.docs.get(k)?.status; return s !== undefined && s !== 'cancelled'; }); // chờ duyệt huỷ hay chờ duyệt bản mới thì bút toán cũ vẫn còn
  faults: Fault[] = [];
  /** Hỏng của riêng lời gọi huỷ. */
  cancelFaults: Fault[] = [];
  /** docKey của từng lời gọi huỷ đã tới. */
  cancels: string[] = [];
  /** Kế toán để chế độ chờ duyệt: huỷ chỉ là đề xuất (document.service.ts:380-398). */
  approval = false;
  posts = 0;
  slowMs = 400;
  /** Giữ trả lời của lần nhận (hoặc lời báo huỷ) kế tiếp tới khi test cho đi: không dựa vào đồng hồ. Lúc bị giữ thì đầu này đã ghi xong. */
  private gate?: { on: 'submit' | 'cancel'; arrived: () => void; released: Promise<void> };
  private async held(on: 'submit' | 'cancel'): Promise<void> { const g = this.gate; if (g?.on !== on) return; this.gate = undefined; g.arrived(); await g.released; }
  holdNext(on: 'submit' | 'cancel' = 'submit'): { arrived: Promise<void>; release: () => void } {
    let arrived!: () => void, release!: () => void;
    const seen = new Promise<void>((r) => { arrived = r; });
    this.gate = { on, arrived, released: new Promise<void>((r) => { release = r; }) };
    return { arrived: seen, release };
  }
  batchSizes: number[] = [];
  /** Danh mục theo đường dẫn; thiếu quyền thì đặt `denied`. */
  lists: Record<string, Record<string, unknown>[]> = {};
  denied = '';
  /** Xác nhận đã nhận tiền theo docKey (cửa receipt-confirmations chỉ trả phiếu CÓ xác nhận). */
  confirmations = new Map<string, { confirmedBy: string; confirmedAt: string; valid: boolean }>();
  asked: string[][] = [];
  /** Trả lời của GET /api/v1/m/pos/stock (L4-TON-Z). */
  stock?: (q: URLSearchParams) => Record<string, unknown>[] | Promise<Record<string, unknown>[]>;
  /** docKey mà gặp trong lô thì cả lô bị 400 (khuôn sai). */
  poison = new Set<string>();
  /** Loại chứng từ khoá không có quyền lập: có một chứng từ loại này thì cả lô bị 403 (document.routes.ts:337-352). */
  noRight = new Set<string>();
  /** Lý do chưa khai: chứng từ vẫn lưu ở trạng thái lỗi, gửi lại cùng bản thì định khoản lại (document.service.ts:504, 672). */
  noReason = new Set<string>();
  tenant = 'gia';
  /** Chi nhánh chưa khai ở Kế toán: cửa nạp từ chối cả gửi lẫn kiểm thử. */
  unknownBranch = '';
  private server!: Server;
  url = '';

  async start(): Promise<this> {
    this.server = createServer((q, s) => { void this.handle(q, s).catch(() => s.destroy()); });
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }
  stop(): Promise<void> { this.server.closeAllConnections(); return new Promise((r) => { this.server.close(() => r()); }); }
  reset(): void { this.faults = []; this.cancelFaults = []; this.cancels = []; this.approval = false; this.posts = 0; this.batchSizes = []; this.poison.clear(); this.noRight.clear(); this.noReason.clear(); this.unknownBranch = ''; this.tenant = 'gia'; this.denied = ''; this.asked = []; }

  private store(d: Doc, pending: boolean): { docKey: string; version: number; status: string; error?: object } {
    const id = `${d.docKey}@${d.version}`, old = this.docs.get(d.docKey);
    (this.bodies.get(id) ?? this.bodies.set(id, new Set()).get(id)!).add(canonicalJson(d));
    if (old && old.version === d.version && old.status !== 'error') { // cùng phiên bản khác nội dung ⇒ từ chối (document.service.ts:507-516)
      return this.bodies.get(id)!.size > 1 ? { docKey: d.docKey, version: d.version, status: 'error', error: { code: 'CONFLICT', message: 'IN-BIZ-005' } } : { docKey: d.docKey, version: d.version, status: 'unchanged' };
    }
    if (old && old.version > d.version) return { docKey: d.docKey, version: d.version, status: 'error', error: { code: 'CONFLICT', message: 'phiên bản cũ' } };
    const missing = (d as { lines?: { reasonCode?: string }[] }).lines?.find((l) => l.reasonCode && this.noReason.has(l.reasonCode))?.reasonCode;
    if (missing) {
      const message = `Lý do ${missing} chưa khai`;
      this.docs.set(d.docKey, { version: d.version, status: 'error', type: d.docType, docNo: d.docNo, date: d.docDate, total: d.totals.total, error: message });
      return { docKey: d.docKey, version: d.version, status: 'error', error: { code: 'POSTING_FAILED', message } };
    }
    const hold = pending ? '' : this.money.post(d as unknown as MoneyDoc);
    const status = pending || hold ? 'pending' : 'posted';
    this.docs.set(d.docKey, { version: d.version, status, type: d.docType, docNo: d.docNo, date: d.docDate, total: d.totals.total });
    this.created.set(id, (this.created.get(id) ?? 0) + 1);
    return { docKey: d.docKey, version: d.version, status, ...(hold ? { error: { code: hold, message: `Mã khoản thu đang ở chứng từ khác (${hold})` } } : {}) };
  }

  private cancel(docKey: string): { requested: boolean; reversed: number; cancelled?: boolean } | null {
    const d = this.docs.get(docKey);
    if (!d) return null;
    if (d.status === 'cancelled') return { requested: false, reversed: 0 };
    if (!this.approval) { d.status = 'cancelled'; return { requested: true, reversed: 1, cancelled: true }; }
    if (d.cancelRequested) return { requested: false, reversed: 0 };
    d.status = 'pending'; d.cancelRequested = true;
    return { requested: true, reversed: 0 };
  }

  private async handle(q: IncomingMessage, s: ServerResponse): Promise<void> {
    this.keys.add(String(q.headers['x-api-key']));
    const send = (code: number, body: unknown) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(body)); };
    const chunks: Buffer[] = [];
    for await (const c of q) chunks.push(c as Buffer);
    const u = new URL(q.url ?? '/', 'http://x');
    if (u.pathname === '/api/v1/tenant') return send(200, { data: { code: this.tenant, name: 'Kế toán giả' } });
    if (q.method === 'GET' && this.denied && u.pathname === this.denied) return send(403, { error: { code: 'FORBIDDEN', message: 'Khoá thiếu quyền' } });
    if (this.stock && u.pathname === '/api/v1/m/pos/stock') return send(200, { data: await this.stock(u.searchParams) });
    if (q.method === 'GET' && !u.pathname.startsWith('/api/v1/documents')) return send(200, { data: this.lists[u.pathname] ?? [] });
    if (u.pathname.endsWith('/receipt-confirmations')) {
      const keys = (u.searchParams.get('docKeys') ?? '').split(',').filter(Boolean);
      this.asked.push(keys);
      return send(200, { data: keys.flatMap((docKey) => (this.confirmations.has(docKey) ? [{ docKey, amount: 0, ...this.confirmations.get(docKey) }] : [])) });
    }
    if (q.method === 'GET' && u.searchParams.has('sourceSystem')) {
      const size = Number(u.searchParams.get('pageSize')), page = Number(u.searchParams.get('page')), day = u.searchParams.get('from');
      const rows = [...this.docs].filter(([, r]) => r.date === day).map(([docKey, r]) => ({ docKey, docNo: r.docNo, status: r.status, total: r.total, version: r.version }));
      return send(200, { data: rows.slice((page - 1) * size, page * size) });
    }
    if (q.method === 'GET') {
      const k = u.searchParams.get('search') ?? '', r = this.docs.get(k);
      return send(200, { data: r ? [{ docKey: k, version: r.version, status: r.status, errorMessage: r.error ?? '' }] : [] });
    }
    if (u.pathname.endsWith('/preflight')) {
      const { document } = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { document: Doc };
      return send(200, { data: { findings: document.branchCode === this.unknownBranch ? [{ code: 'BRANCH', severity: 'block', path: 'branchCode', title: 'Chi nhánh chưa khai' }] : [] } });
    }
    if (u.pathname === '/api/v1/documents/cancel') {
      const { docKey } = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { docKey: string };
      this.cancels.push(docKey);
      const f = this.cancelFaults.shift() ?? 'ok';
      if (f === 'chet-truoc') { s.destroy(); return; }
      if (f === '500-truoc') return send(500, { error: { code: 'INTERNAL', message: 'hỏng' } });
      if (f === '409') return send(409, { error: { code: 'PERIOD_LOCKED', message: 'kỳ đã khoá' } });
      if (f === '401') return send(401, { error: { code: 'UNAUTHORIZED', message: 'khoá sai' } });
      const r = this.cancel(docKey);
      await this.held('cancel');
      if (f === 'chet-sau') { s.destroy(); return; }
      return r ? send(200, { data: r }) : send(404, { error: { code: 'NOT_FOUND', message: `Không tìm thấy chứng từ ${docKey}` } });
    }
    this.posts++;
    const f = this.faults.shift() ?? 'ok';
    const { documents } = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { documents: Doc[] };
    this.batchSizes.push(documents.length);
    if (f === 'chet-truoc') { s.destroy(); return; }
    if (f === '500-truoc') return send(500, { error: { code: 'INTERNAL', message: 'hỏng' } });
    if (f === '409') return send(409, { error: { code: 'CONFLICT', message: 'xung đột' } });
    if (f === '429') return send(429, { error: { code: 'RATE_LIMITED', message: 'chậm lại' } });
    // chép lại khoá vào câu lỗi để thử việc che khoá
    if (f === '401') return send(401, { error: { code: 'UNAUTHORIZED', message: `khoá ${String(q.headers['x-api-key'])} sai` } });
    const denied = documents.find((d) => this.noRight.has(d.docType));
    if (denied) return send(403, { error: { code: 'FORBIDDEN', message: `Không có quyền lập ${denied.docType}` } });
    if (documents.some((d) => this.poison.has(d.docKey))) return send(400, { error: { code: 'VALIDATION_ERROR', message: 'khuôn sai' } });
    const rows = documents.map((d) => d.branchCode === this.unknownBranch ? { docKey: d.docKey, version: d.version, status: 'error', error: { code: 'VALIDATION_ERROR', message: 'Chi nhánh chưa khai' } } : this.store(d, f === 'cho-duyet'));
    await this.held('submit');
    if (f === 'chet-sau') { s.destroy(); return; }
    if (f === '500-sau') return send(500, { error: { code: 'INTERNAL', message: 'hỏng sau khi ghi' } });
    if (f === 'cut') { s.writeHead(200, { 'content-type': 'application/json' }); s.end('{"data":[{"docKey":'); return; }
    if (f === 'thieu-dong') return send(200, { data: rows.slice(1) });
    if (f === 'cham') await new Promise((r) => setTimeout(r, this.slowMs));
    return send(200, { data: rows });
  }
}
