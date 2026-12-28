// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — cửa ra nhà cung cấp hoá đơn điện tử. Hiện chỉ có bản GIẢ LẬP: không phát hành thật, không gọi mạng, không cần thông tin đăng nhập; bản chạy thật từ chối dùng nó.
import { sql } from 'kysely';
import { inTx } from './ngu-canh.js';

export interface Buyer { tax_code: string; name: string; company: string; address: string; phone: string; email: string }
export interface InvoiceItem { line_key: string; name: string; unit: string; qty: string; unit_price: string; tax_code: string; net: string; tax: string; gross: string }
export interface InvoiceRequest { txnId: string; docNo: string; buyer: Buyer; lines: InvoiceItem[]; net: string; tax: string; gross: string;
  /** Có thì đây là hoá đơn điều chỉnh GIẢM cho hoá đơn này; tiền ở trên là số giảm, ghi dương. */
  adjusts?: { invoiceNo: string; invoiceDate: string; reason: string } }
export interface IssuedInvoice { invoiceNo: string; invoiceDate: string; taxAccepted: boolean }

/** Nhà cung cấp hoặc cơ quan thuế từ chối dứt khoát: chưa có gì được tạo. Mọi lỗi khác coi là CHƯA RÕ kết quả. */
export class InvoiceRejected extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'InvoiceRejected'; }
}

export interface InvoiceProvider {
  readonly name: string;
  readonly simulated: boolean;
  /** Tra theo mã giao dịch của Kiot. null = nhà cung cấp chắc chắn chưa có. */
  find(txnId: string): Promise<IssuedInvoice | null>;
  /** Tra theo số hoá đơn, kể cả hoá đơn lập tay trên trang của nhà cung cấp. gross = tổng tiền trên hoá đơn. */
  findByNo(invoiceNo: string): Promise<(IssuedInvoice & { gross: string }) | null>;
  /** Phát hành; gọi lại cùng mã giao dịch phải trả về đúng hoá đơn cũ. */
  issue(r: InvoiceRequest): Promise<IssuedInvoice>;
  /** Gửi cơ quan thuế hoá đơn đã có số. Gọi lại không gây hại. */
  sendTax(txnId: string): Promise<void>;
  /** Bản PDF của hoá đơn; null = nhà cung cấp không có. */
  pdf(invoiceNo: string): Promise<Uint8Array | null>;
  /** Gửi hoá đơn tới các địa chỉ. Nhà cung cấp gửi, không phải Kiot. */
  email(invoiceNo: string, to: readonly string[]): Promise<void>;
}
// [2026-12-27 08:47 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — hạn chờ dùng chung cho mọi lời gọi ra ngoài (dời từ gui.ts)
/** Hạn chờ mỗi lời gọi nhà cung cấp: một lượt gọi nhiều nhất hai lần, vẫn ngắn hơn hẳn hạn giữ việc 90 giây (ghi.ts › LEASE_MS). */
export const CALL_TIMEOUT_MS = 15_000;
/** Quá hạn là CHƯA RÕ kết quả, không phải thất bại: lời gọi có thể vẫn tới nơi, nên lượt sau tra trước. */
export function within<T>(ms: number, call: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Nhà cung cấp không trả lời sau ${ms / 1000} giây`)), ms); });
  return Promise.race([call, late]).finally(() => clearTimeout(timer));
}
export type ProviderFactory = (tenantId: string) => InvoiceProvider | null;

const MAU = /^0{10}$/;
interface SimRow { n: number; invoice_date: string; tax_sent: boolean }
const simNo = (invoiceNo: string) => Number(/^GIALAP(\d{7})$/.exec(invoiceNo)?.[1] ?? 0);
/** Một trang PDF hợp lệ, chữ không dấu vì chỉ dùng phông có sẵn của trình đọc. */
function simPdf(lines: readonly string[]): Uint8Array {
  const text = `BT /F1 14 Tf 50 780 Td 22 TL ${lines.map((l) => `(${l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&')}) '`).join(' ')} ET`;
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return n; });
  const xref = out.length;
  return Buffer.from(`${out}xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`, 'latin1');
}
const view = (r: SimRow): IssuedInvoice => ({ invoiceNo: `GIALAP${String(r.n).padStart(7, '0')}`, invoiceDate: r.invoice_date, taxAccepted: r.tax_sent });

/** Nhà cung cấp giả lập, sổ ở kiot_einvoice_gia_lap. Mã số thuế 0000000000 thì từ chối người mua, để thử đường sửa rồi gửi lại. */
export function simulatedProvider(tenantId: string): InvoiceProvider {
  const find = (txnId: string) => inTx(async (tx) => {
    const r = (await sql<SimRow>`SELECT n, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, tax_sent FROM kiot_einvoice_gia_lap WHERE tenant_id = ${tenantId}::bigint AND txn_id = ${txnId}::uuid`.execute(tx)).rows[0];
    return r ? view(r) : null;
  });
  return {
    name: 'gia_lap', simulated: true, find,
    findByNo: (no) => inTx(async (tx) => {
      const n = simNo(no);
      const r = n > 0 && (await sql<SimRow & { gross: string }>`SELECT n, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, tax_sent, request->>'gross' AS gross FROM kiot_einvoice_gia_lap WHERE tenant_id = ${tenantId}::bigint AND n = ${n}`.execute(tx)).rows[0];
      return r ? { ...view(r), gross: r.gross } : null;
    }),
    async issue(r) {
      if (MAU.test(r.buyer.tax_code)) throw new InvoiceRejected('BUYER_TAX_CODE', 'Mã số thuế người mua không tồn tại (nhà cung cấp giả lập)');
      await inTx(async (tx) => {
        await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot_einvoice_gia_lap:${tenantId}`}, 0))`.execute(tx);
        await sql`INSERT INTO kiot_einvoice_gia_lap (tenant_id, txn_id, n, request, invoice_date)
          SELECT ${tenantId}::bigint, ${r.txnId}::uuid, coalesce(max(n), 0) + 1, ${JSON.stringify(r)}::jsonb, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            FROM kiot_einvoice_gia_lap WHERE tenant_id = ${tenantId}::bigint
          ON CONFLICT (tenant_id, txn_id) DO NOTHING`.execute(tx);
      });
      return (await find(r.txnId))!;
    },
    async sendTax(txnId) {
      await inTx((tx) => sql`UPDATE kiot_einvoice_gia_lap SET tax_sent = true WHERE tenant_id = ${tenantId}::bigint AND txn_id = ${txnId}::uuid`.execute(tx));
    },
    pdf: (no) => inTx(async (tx) => {
      const r = (await sql<{ request: InvoiceRequest }>`SELECT request FROM kiot_einvoice_gia_lap WHERE tenant_id = ${tenantId}::bigint AND n = ${simNo(no)}`.execute(tx)).rows[0]?.request;
      return r ? simPdf(['HOA DON GIA LAP - KHONG CO GIA TRI', `${r.adjusts ? `Dieu chinh giam cho ${r.adjusts.invoiceNo}` : 'Hoa don ban'} - so ${no}`, `Chung tu ${r.docNo}`, `Nguoi mua: ${r.buyer.name}`, `Tong tien: ${r.gross}`]) : null;
    }),
    async email(no, to) {
      // địa chỉ đuôi .invalid (RFC 2606) thì từ chối, để thử đường gửi thư hỏng
      if (to.some((x) => x.endsWith('.invalid'))) throw new InvoiceRejected('EMAIL_REJECTED', 'Địa chỉ email không nhận được thư (nhà cung cấp giả lập)');
      await inTx((tx) => sql`UPDATE kiot_einvoice_gia_lap SET emails = emails || ${[...to]}::text[] WHERE tenant_id = ${tenantId}::bigint AND n = ${simNo(no)}`.execute(tx));
    },
  };
}

let connected: ProviderFactory | null = null;
/** Gắn nhà cung cấp lúc khởi động; trả hàm gỡ. */
export function registerInvoiceProvider(f: ProviderFactory): () => void { connected = f; return () => { connected = null; }; }
/** Bản chạy thật chưa có nhà cung cấp nào: không bao giờ rơi về bản giả lập. */
export const defaultProvider: ProviderFactory = (tenantId) => (connected ? connected(tenantId) : process.env.NODE_ENV === 'production' ? null : simulatedProvider(tenantId));
