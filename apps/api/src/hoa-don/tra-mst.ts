// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:47 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — tra mã số thuế ra tên và địa chỉ đơn vị (open-pos@104b3075:react/src/api/einvoice.ts:279-300 lookupTaxCode). Nguồn tra hiện chỉ có bản GIẢ LẬP, không gọi mạng. Tra không được thì vẫn gõ tay, không chặn gửi hoá đơn.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { taxDigits } from '@open-kiot/retail-kernel';
import { shortWait } from './cho-ngan.js';
import { within } from './nha-cung-cap.js';

export interface Taxpayer { name: string; address: string; status: string; active: boolean }
/** null = mã không tồn tại; ném lỗi = nguồn tra không trả lời. */
export type TaxpayerSource = (code: string) => Promise<Taxpayer | null>;

const SAMPLES: Record<string, Taxpayer> = {
  '0312345678': { name: 'CÔNG TY GIẢ LẬP HOẠT ĐỘNG', address: 'Số 1 phố Giả Lập, Hà Nội', status: 'Đang hoạt động', active: true },
  '0312345679': { name: 'CÔNG TY GIẢ LẬP ĐÃ ĐÓNG', address: '', status: 'Ngừng hoạt động', active: false },
};
export const simulatedTaxpayers: TaxpayerSource = async (code) => SAMPLES[code] ?? null;
const defaultSource = (): TaxpayerSource | null => (process.env.NODE_ENV === 'production' ? null : simulatedTaxpayers);

const TTL_MS = 24 * 3_600_000, MAX = 1_000, TIMEOUT_MS = 8_000;
const cache = new Map<string, { at: number; got: Taxpayer }>();
export interface TaxLookup { code: string; found: boolean; name: string; address: string; status: string; active: boolean; /** Câu nhắc hoặc lý do không tra được. */ message: string }

/** Mã chi nhánh 13 số tra theo 10 số đầu; mã 12 số là căn cước cá nhân, không đem tra. Chỉ nhớ kết quả tra ra. */
export async function lookupTaxpayer(raw: string, source: TaxpayerSource | null = defaultSource(), now = Date.now(), timeoutMs = TIMEOUT_MS): Promise<TaxLookup> {
  const code = taxDigits(raw), none = (message: string): TaxLookup => ({ code, found: false, name: '', address: '', status: '', active: false, message });
  if (code.length === 12) return none('Mã căn cước cá nhân, không tra được tên đơn vị: nhập tên khách bằng tay.');
  if (code.length !== 10 && code.length !== 13) return none('Mã số thuế phải có 10 số, 12 số nếu là căn cước công dân, hoặc 13 số nếu là chi nhánh.');
  const key = code.slice(0, 10), kept = cache.get(key);
  let got = kept && now - kept.at < TTL_MS ? kept.got : null;
  if (!got) {
    if (!source) return none('Chưa nối dịch vụ tra mã số thuế: nhập tay.');
    try { got = await within(timeoutMs, source(key)); } catch { return none('Không kết nối được dịch vụ tra mã số thuế: nhập tay.'); } // nuot-loi: tra không được không chặn việc gửi hoá đơn
    if (!got) return none('Mã số thuế không tồn tại.');
    cache.delete(key);
    if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: now, got });
  }
  return { code, found: true, ...got, message: got.active ? '' : `Đơn vị này đang ở trạng thái: ${got.status || 'không hoạt động'}` };
}

export const taxpayerLookupAction = defineAction({
  id: 'kiot.taxpayer.lookup', title: 'Tra mã số thuế người mua', permission: 'kiot:hoa-don-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ tax_code: z.string().trim().min(1).max(20) }),
  output: z.object({ code: z.string(), found: z.boolean(), name: z.string(), address: z.string(), status: z.string(), active: z.boolean(), message: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/hoa-don/ma-so-thue/:tax_code' }, mcp: false, ai: 'read' },
  // nguồn tra chậm không giữ giao dịch CSDL (L3-THU-NGOAI-GD); lời gọi vẫn chạy tiếp, bấm tra lần nữa thì có kết quả
  async handler(_ctx, i) {
    const code = taxDigits(i.tax_code), r = await shortWait(`mst:${code}`, () => lookupTaxpayer(i.tax_code), 2_000);
    return r.done ? r.value : { code, found: false, name: '', address: '', status: '', active: false, message: 'Dịch vụ tra mã số thuế đang chậm: bấm Tra cứu lại sau ít giây, hoặc nhập tay.' };
  },
});
