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
}
export type ProviderFactory = (tenantId: string) => InvoiceProvider | null;

const MAU = /^0{10}$/;
interface SimRow { n: number; invoice_date: string; tax_sent: boolean }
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
      const n = /^GIALAP(\d{7})$/.exec(no)?.[1];
      const r = n && (await sql<SimRow & { gross: string }>`SELECT n, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, tax_sent, request->>'gross' AS gross FROM kiot_einvoice_gia_lap WHERE tenant_id = ${tenantId}::bigint AND n = ${Number(n)}`.execute(tx)).rows[0];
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
  };
}

/** Bản chạy thật chưa có nhà cung cấp nào: không bao giờ rơi về bản giả lập. */
export const defaultProvider: ProviderFactory = (tenantId) => (process.env.NODE_ENV === 'production' ? null : simulatedProvider(tenantId));
