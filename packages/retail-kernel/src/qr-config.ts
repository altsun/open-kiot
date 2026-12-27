// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — luật cấu hình nhận tiền QR của cửa hàng (thuần): ngân hàng, ảnh nhận được, thứ bắt buộc. Theo open-pos includes/class-tgs-pos-qr-config.php (missing_items, save_config, handle_qr_upload, banks).
export interface QrBank { bin: string; code: string; name: string }
const B = (s: string): QrBank => { const [bin, code, name] = s.split('|'); return { bin: bin!, code: code!, name: name! }; };
/** Ngân hàng nhận được mã VietQR, theo mã BIN của NAPAS. */
export const QR_BANKS: readonly QrBank[] = [
  '970415|ICB|VietinBank', '970436|VCB|Vietcombank', '970418|BIDV|BIDV', '970405|VBA|Agribank',
  '970448|OCB|OCB', '970422|MB|MB Bank', '970407|TCB|Techcombank', '970416|ACB|ACB',
  '970432|VPB|VPBank', '970423|TPB|TPBank', '970403|STB|Sacombank', '970437|HDB|HDBank',
  '970454|VCCB|Ngân hàng Bản Việt (BVBank)', '970429|SCB|SCB', '970441|VIB|VIB', '970443|SHB|SHB',
  '970431|EIB|Eximbank', '970426|MSB|MSB', '970427|VAB|VietABank', '970428|NAB|Nam A Bank',
  '970430|PGB|PGBank', '970433|VIETBANK|VietBank', '970438|BVB|BaoViet Bank', '970440|SEAB|SeABank',
  '970446|COOPBANK|Co-opBank', '970449|LPB|LPBank', '970452|KLB|KienLongBank', '970400|SGICB|SaigonBank',
  '970409|BAB|BacA Bank', '970412|PVCB|PVcomBank', '970414|OCEANBANK|OceanBank', '970419|NCB|NCB',
  '970421|VRB|VRB', '970425|ABB|ABBANK', '970434|IVB|Indovina Bank', '970442|HLBVN|Hong Leong Việt Nam',
  '546034|CAKE|CAKE by VPBank', '546035|Ubank|Ubank by VPBank', '963388|TIMO|Timo by BVBank', '971011|VNPTMONEY|VNPT Money',
  '971005|VIETTELMONEY|Viettel Money',
].map(B);
export const findQrBank = (bin: string): QrBank | null => QR_BANKS.find((b) => b.bin === bin) ?? null;

/** Ảnh điện thoại thường 1–3 MB. */
export const QR_IMAGE_MAX = 8 * 1024 * 1024;
export type QrImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
const at = (b: Uint8Array, i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
/** Loại ảnh theo nội dung tệp, không tin đuôi tệp hay loại máy khách khai; không phải ảnh nhận được ⇒ null. */
export function qrImageType(b: Uint8Array): QrImageType | null {
  if (at(b, 0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(b, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(b, 0, 0x47, 0x49, 0x46, 0x38) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif';
  return at(b, 0, 0x52, 0x49, 0x46, 0x46) && at(b, 8, 0x57, 0x45, 0x42, 0x50) ? 'image/webp' : null;
}
export function qrImageProblem(label: string, b: Uint8Array): string | null {
  if (!b.length) return `${label}: tệp rỗng, chọn lại ảnh.`;
  if (b.length > QR_IMAGE_MAX) return `${label}: lớn hơn 8MB. Chụp lại hoặc giảm dung lượng ảnh.`;
  return qrImageType(b) ? null : `${label}: chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF. Nếu chụp bằng iPhone, vào Cài đặt > Camera > Định dạng, chọn "Tương thích nhất" rồi chụp lại.`;
}

export const QR_REQUIRED = ['qr_image', 'bill_image', 'submitter_name', 'contact_phone', 'submitter_role'] as const;
export type QrRequired = (typeof QR_REQUIRED)[number];
export const QR_REQUIRED_LABEL: Record<QrRequired, string> = { qr_image: 'Ảnh mã QR', bill_image: 'Ảnh phiếu bán hàng', submitter_name: 'Họ tên người điền', contact_phone: 'Số điện thoại người điền', submitter_role: 'Chức vụ tại cửa hàng' };
/** Thứ bắt buộc còn thiếu, đúng thứ tự trên màn; ảnh đã gửi lần trước thì không phải gửi lại. */
export const qrMissing = (v: Partial<Record<QrRequired, string | boolean | null>>): QrRequired[] => QR_REQUIRED.filter((k) => { const x = v[k]; return typeof x === 'string' ? x.trim() === '' : !x; });
/** Số tài khoản chỉ giữ chữ và số, như POS. */
export const qrAccountNumber = (v: string): string => v.replace(/[^0-9A-Za-z]/g, '');

export type QrStatus = 'pending' | 'approved' | 'rejected';
export type QrGroup = 'full' | 'no_qr' | 'no_bill' | 'missing' | 'approved';
/** Nhóm lọc ở bảng tổng hợp; một cửa hàng thuộc nhiều nhóm được. */
export function qrGroups(c: { hasQr: boolean; hasBill: boolean; status: QrStatus | '' }): QrGroup[] {
  if (c.status === '') return ['missing'];
  return [...(c.hasQr && c.hasBill ? ['full' as const] : []), ...(c.hasQr ? [] : ['no_qr' as const]), ...(c.hasBill ? [] : ['no_bill' as const]), ...(c.status === 'approved' ? ['approved' as const] : [])];
}
