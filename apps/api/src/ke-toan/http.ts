// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:32 AM Johnny Chu - Chu Hoàng Anh] P4-2 — KetoanApiAdapter: AccountingPort qua API đang chạy của Open Kế toán (ADR-0008 §2). Không ném vì lỗi mạng / HTTP khi gửi: trả kết quả để máy trạng thái xử.
//   Đường ra qua egressFetch('peer') của lõi (staging tự trung hoà). Khoá API chỉ nằm trong header, không vào lỗi hay log.
import { egressFetch } from '@bizcity/platform/core/egress';
import type { AccountingPort, DocumentKey, LedgerDayRow, LedgerDocument, PreflightResult, TenantInfo } from './port.js';
import { shouldSplitBatch, type DeliveryOutcome } from './trang-thai.js';

export interface KetoanApiConfig {
  baseUrl: string;
  apiKey: string;
  /** Một lần gọi (kể cả đọc thân trả về). */
  timeoutMs?: number;
  /** Cả lượt submit / status; hết thì phần còn lại coi như chưa gửi. Phải ngắn hơn thời gian giữ việc của hàng đợi. */
  budgetMs?: number;
}
type Failure = Extract<DeliveryOutcome, { kind: 'http' | 'network' }>;
type Reply = { ok: true; data: unknown; at?: Date } | { ok: false; failure: Failure };

/** Lỗi khi hỏi (preflight / tenantInfo) — người dùng đang chờ câu trả lời nên ném có mã. */
export class KetoanApiError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'KetoanApiError'; }
}

/** Mã lỗi mạng chắc chắn chưa có byte nào tới ứng dụng đầu kia. */
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UAR_EGRESS_NEUTRALIZED']);
const codeOf = (e: unknown): string => {
  for (let x = e as { code?: unknown; cause?: unknown; errors?: unknown[] } | undefined, i = 0; x && i < 5; x = (x.cause ?? x.errors?.[0]) as typeof x, i++) if (typeof x.code === 'string') return x.code;
  return (e as { name?: string })?.name ?? 'NETWORK';
};
/** Loại chứng từ mà khoá API cũ có thể chưa có quyền: thiếu thì chỉ chứng từ đó dừng, không dừng việc gửi đơn. */
const SIDE_TYPES: ReadonlySet<string> = new Set(['manual_journal']);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

export class KetoanApiAdapter implements AccountingPort {
  constructor(private readonly cfg: KetoanApiConfig) {}

  async submit(docs: readonly LedgerDocument[]): Promise<Map<string, DeliveryOutcome>> {
    const end = Date.now() + (this.cfg.budgetMs ?? 240_000);
    const out = new Map<string, DeliveryOutcome>();
    const r = await this.batch(docs);
    if (r.ok) return fill(out, docs, r.data);
    // [2026-12-28 02:30 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — Kế toán gác quyền theo loại chứng từ và một loại thiếu quyền thì cả lô bị 403 (open-ketoan document.routes.ts:337-352) ⇒ gửi lại theo từng loại
    if (r.failure.kind === 'http' && r.failure.status === 403) {
      const types = [...new Set(docs.map((d) => d.docType))];
      for (const type of types) {
        const same = docs.filter((d) => d.docType === type);
        const one = types.length === 1 ? r : Date.now() > end ? { ok: false as const, failure: { kind: 'network', sent: false, call: 'submit', message: 'Hết giờ của lượt gửi' } as const } : await this.batch(same);
        if (one.ok) { fill(out, same, one.data); continue; }
        for (const d of same) out.set(d.docKey, one.failure.kind === 'http' && one.failure.status === 403 && SIDE_TYPES.has(type) ? { ...one.failure, typeOnly: true } : one.failure);
      }
      return out;
    }
    if (r.failure.kind !== 'http' || !shouldSplitBatch(r.failure.status, docs.length)) { for (const d of docs) out.set(d.docKey, r.failure); return out; }
    for (const d of docs) { // một chứng từ làm hỏng cả lô ⇒ gửi lẻ, chỉ chứng từ đó bị chặn
      if (Date.now() > end) { out.set(d.docKey, { kind: 'network', sent: false, call: 'submit', message: 'Hết giờ của lượt gửi' }); continue; }
      const one = await this.batch([d]);
      if (one.ok) fill(out, [d], one.data); else out.set(d.docKey, one.failure);
    }
    return out;
  }

  async status(keys: readonly DocumentKey[]): Promise<Map<string, DeliveryOutcome>> {
    const end = Date.now() + (this.cfg.budgetMs ?? 240_000);
    const out = new Map<string, DeliveryOutcome>();
    for (const k of keys) {
      if (Date.now() > end) { out.set(k.docKey, { kind: 'network', sent: false, call: 'lookup', message: 'Hết giờ của lượt tra' }); continue; }
      const r = await this.call('GET', `/api/v1/documents?pageSize=20&search=${encodeURIComponent(k.docKey)}`, undefined, 'lookup');
      if (!r.ok) { out.set(k.docKey, r.failure); continue; }
      const row = (Array.isArray(r.data) ? r.data as Record<string, unknown>[] : []).find((x) => x?.docKey === k.docKey);
      const s = row?.status;
      // bản ở Kế toán cũ hơn bản đang hỏi ⇒ bản này chưa tới
      if (!row || Number(row.version) < k.version) { out.set(k.docKey, { kind: 'lookup', status: 'missing' }); continue; }
      out.set(k.docKey, s === 'posted' || s === 'pending' || s === 'error' || s === 'cancelled'
        ? { kind: 'lookup', status: s, message: this.clean(str(row.errorMessage) ?? '') } : { kind: 'network', sent: true, call: 'lookup', message: `Trạng thái lạ: ${String(s).slice(0, 40)}` });
    }
    return out;
  }

  // [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] P4-2 — báo huỷ đơn chờ tiền đã gửi (document.routes.ts:245)
  async cancel(items: readonly { docKey: string; reason: string }[]): Promise<Map<string, DeliveryOutcome>> {
    const end = Date.now() + (this.cfg.budgetMs ?? 240_000);
    const out = new Map<string, DeliveryOutcome>();
    for (const { docKey, reason } of items) {
      if (Date.now() > end) { out.set(docKey, { kind: 'network', sent: false, call: 'cancel', message: 'Hết giờ của lượt huỷ' }); continue; }
      const r = await this.call('POST', '/api/v1/documents/cancel', { docKey, reason }, 'cancel');
      if (r.ok) { out.set(docKey, { kind: 'cancel', status: (r.data as { cancelled?: unknown } | null)?.cancelled === true ? 'cancelled' : 'requested' }); continue; }
      // 404 có thể là sai địa chỉ: chỉ tin "không có chứng từ" khi tra danh sách cũng không thấy
      const seen = r.failure.kind === 'http' && r.failure.status === 404 ? (await this.status([{ docKey, version: 1 }])).get(docKey) : undefined;
      out.set(docKey, seen?.kind === 'lookup' && seen.status === 'missing' ? { kind: 'cancel', status: 'missing' } : r.failure);
    }
    return out;
  }

  async preflight(doc: LedgerDocument): Promise<PreflightResult> {
    const d = (await this.ask('POST', '/api/v1/intake/preflight', { document: doc, save: false })) as { findings?: Record<string, unknown>[] };
    const findings = (d.findings ?? []).map((f) => ({ code: String(f.code ?? ''), path: String(f.path ?? ''), message: this.clean(String(f.title ?? '')), blocking: f.severity === 'block' }));
    return { ok: !findings.some((f) => f.blocking), findings };
  }

  async tenantInfo(): Promise<TenantInfo> {
    const r = await this.answer('GET', '/api/v1/tenant');
    const d = r.data as { code?: unknown; name?: unknown };
    if (typeof d?.code !== 'string') throw new KetoanApiError('BAD_REPLY', 'Địa chỉ này không trả lời như Open Kế toán');
    return { code: d.code, name: String(d.name ?? ''), ...(r.at ? { serverTime: r.at } : {}) };
  }

  async day(date: string): Promise<LedgerDayRow[]> {
    const size = 500, out: LedgerDayRow[] = [];
    for (let page = 1; page <= 200; page++) {
      const rows = await this.ask('GET', `/api/v1/documents?sourceSystem=kiot&from=${date}&to=${date}&pageSize=${size}&page=${page}`);
      if (!Array.isArray(rows)) throw new KetoanApiError('BAD_REPLY', 'Danh sách chứng từ không đọc được');
      for (const x of rows as Record<string, unknown>[]) out.push({ docKey: String(x.docKey), docNo: String(x.docNo ?? ''), status: x.status as LedgerDayRow['status'], total: String(x.total) });
      if (rows.length < size) return out;
    }
    throw new KetoanApiError('TOO_MANY', 'Quá nhiều chứng từ trong một ngày');
  }

  async list(path: string): Promise<Record<string, unknown>[]> {
    const rows = await this.ask('GET', path);
    if (!Array.isArray(rows)) throw new KetoanApiError('BAD_REPLY', 'Danh sách của Open Kế toán không đọc được');
    return rows as Record<string, unknown>[];
  }

  private batch(docs: readonly LedgerDocument[]): Promise<Reply> { return this.call('POST', '/api/v1/documents/batch', { documents: docs }, 'submit'); }

  private async ask(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> { return (await this.answer(method, path, body)).data; }

  private async answer(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Extract<Reply, { ok: true }>> {
    const r = await this.call(method, path, body, 'lookup');
    if (r.ok) return r;
    const f = r.failure;
    throw new KetoanApiError(f.kind === 'http' ? `HTTP_${f.status}` : 'NETWORK', f.message ?? 'Không gọi được Open Kế toán');
  }

  private async call(method: 'GET' | 'POST', path: string, body: unknown, call: 'submit' | 'lookup' | 'cancel'): Promise<Reply> {
    try {
      const res = await egressFetch('peer', this.cfg.baseUrl + path, { method, redirect: 'manual', signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 60_000),
        headers: { 'x-api-key': this.cfg.apiKey, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const json = parseReply(await res.text());
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, failure: { kind: 'http', status: res.status, call, ...(str(json?.error?.code) ? { code: str(json?.error?.code)!.slice(0, 64) } : {}), message: this.clean(str(json?.error?.message) ?? `HTTP ${res.status}`) } };
      }
      // 200 mà thân hỏng / cụt: đầu kia có thể đã nhận
      if (!json || !('data' in json)) return { ok: false, failure: { kind: 'network', sent: true, call, message: 'Trả lời không đọc được' } };
      const at = new Date(res.headers.get('date') ?? '');
      return { ok: true, data: json.data, ...(Number.isNaN(at.getTime()) ? {} : { at }) };
    } catch (e) {
      const code = codeOf(e);
      return { ok: false, failure: { kind: 'network', sent: !NOT_SENT.has(code), call, message: `Không có trả lời (${code})` } };
    }
  }

  /** Câu lỗi của đầu kia: cắt ngắn, và phòng khi nó chép lại khoá. */
  private clean(s: string): string { return s.replaceAll(this.cfg.apiKey, '***').slice(0, 400); }
}

type ReplyBody = { data?: unknown; error?: { code?: unknown; message?: unknown } };
function parseReply(text: string): ReplyBody | null {
  try { const v: unknown = JSON.parse(text); return v && typeof v === 'object' ? v as ReplyBody : null; } catch { return null; }
}

/** Ghép kết quả theo docKey; chứng từ không có trong thân trả về ⇒ không biết, phải gửi lại. */
function fill(out: Map<string, DeliveryOutcome>, docs: readonly LedgerDocument[], data: unknown): Map<string, DeliveryOutcome> {
  const rows = new Map((Array.isArray(data) ? data as Record<string, unknown>[] : []).map((r) => [r?.docKey, r]));
  for (const d of docs) {
    const r = rows.get(d.docKey), s = r?.status;
    const err = r?.error as { code?: unknown; message?: unknown } | undefined;
    out.set(d.docKey, r && Number(r.version) === d.version && (s === 'posted' || s === 'pending' || s === 'unchanged' || s === 'error')
      ? { kind: 'result', status: s, ...(str(err?.code) ? { code: str(err?.code)!.slice(0, 64) } : {}), message: (str(err?.message) ?? '').slice(0, 400), ...(str(r.intakeId) ? { intakeId: str(r.intakeId)! } : {}) }
      : { kind: 'network', sent: true, call: 'submit', message: 'Trả lời thiếu chứng từ này' });
  }
  return out;
}
