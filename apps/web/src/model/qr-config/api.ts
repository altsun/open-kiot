// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — hợp đồng và luật thuần của màn Cấu hình QR: kiểm form trước khi gửi, đọc ảnh thành base64, nhãn trạng thái, lọc và tìm ở bảng tổng hợp. Theo open-pos react/src/features/qrConfig/qrConfig.ts và assets/js/tgs-pos-qr-overview.js.
import { qrImageProblem, qrMissing, QR_IMAGE_MAX, type QrBank, type QrGroup, type QrRequired } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../http';

export const QR_SETUP_HASH = '#/cau-hinh-qr', QR_OVERVIEW_HASH = `${QR_SETUP_HASH}/tong-hop`;
export const isQrSetupHash = (hash: string): boolean => /^#\/?cau-hinh-qr(\/|\?|$)/.test(hash);
export const isOverviewHash = (hash: string): boolean => /^#\/?cau-hinh-qr\/tong-hop(\?|$)/.test(hash);

export const TEXTS = ['submitter_name', 'contact_phone', 'submitter_role', 'bill_shop_name', 'bill_phone', 'bill_address', 'bank_bin', 'account_number', 'account_holder', 'shop_note'] as const;
export type QrForm = Record<(typeof TEXTS)[number], string>;
export type Which = 'qr_image' | 'bill_image';
export interface QrConfig extends QrForm { id: string; branch: string; has_qr: boolean; has_bill: boolean; bank_code: string; bank_name: string; submitted_by_name: string; submitted_at: string; submit_count: number;
  status: 'pending' | 'approved' | 'rejected'; admin_note: string; reviewed_by_name: string; reviewed_at: string | null }
export interface QrSetup { branch: string; config: QrConfig | null; missing: QrRequired[]; configured: boolean; banks: QrBank[] }
export interface QrShop { branch: string; counters: string[]; groups: QrGroup[]; config: QrConfig | null }
export interface Picked { file_name: string; data: string; bytes: Uint8Array }

const SEND = { timeoutMs: 120_000 }, READ = { timeoutMs: 30_000 };
export const qrSetupApi = (call: KeyedCall) => ({
  get: (quay: string): Promise<QrSetup> => call('kiot.qr-config.get', { quay }, READ),
  submit: (body: Record<string, unknown>, key: string): Promise<QrConfig> => call('kiot.qr-config.submit', body, { ...SEND, key }),
  image: async (id: string, which: Which): Promise<string> => { const x = (await call('kiot.qr-config.image', { id, which }, READ)) as { content_type: string; data: string }; return `data:${x.content_type};base64,${x.data}`; },
  overview: async (): Promise<QrShop[]> => ((await call('kiot.qr-config.overview', {}, READ)) as { shops: QrShop[] }).shops,
  review: (c: QrConfig, status: 'approved' | 'rejected', note: string, key: string): Promise<QrConfig> => call('kiot.qr-config.review', { id: c.id, status, note, submit_count: c.submit_count }, { key }),
});
export type QrSetupApi = ReturnType<typeof qrSetupApi>;

export const formOf = (c: QrConfig | null): QrForm => Object.fromEntries(TEXTS.map((k) => [k, c?.[k] ?? ''])) as QrForm;
/** Thứ bắt buộc còn thiếu nếu gửi ngay: ảnh đã gửi lần trước thì không phải chọn lại. */
export const missingIn = (c: QrConfig | null, v: QrForm, files: Partial<Record<Which, Picked>>): QrRequired[] => qrMissing({ ...v, qr_image: !!files.qr_image || !!c?.has_qr, bill_image: !!files.bill_image || !!c?.has_bill });

const toBase64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
/** Đọc ảnh vừa chọn. Quá lớn thì không đọc vào bộ nhớ; loại ảnh xét theo nội dung như máy chủ. */
export async function readPicked(label: string, f: File): Promise<{ picked: Picked } | { problem: string }> {
  const head = f.size > QR_IMAGE_MAX ? new Uint8Array(QR_IMAGE_MAX + 1) : new Uint8Array(await f.arrayBuffer());
  const problem = qrImageProblem(`${label} ("${f.name}")`, head);
  return problem ? { problem } : { picked: { file_name: f.name.slice(-200), data: toBase64(head), bytes: head } };
}

export type StatusKey = 'none' | 'no_qr' | 'no_bill' | 'approved' | 'rejected' | 'pending';
export function statusOf(c: Pick<QrConfig, 'has_qr' | 'has_bill' | 'status'> | null): StatusKey {
  return !c ? 'none' : !c.has_qr ? 'no_qr' : !c.has_bill ? 'no_bill' : c.status;
}
export const TONE: Record<StatusKey, 'success' | 'warning' | 'danger' | 'info'> = { none: 'danger', no_qr: 'warning', no_bill: 'warning', approved: 'success', rejected: 'warning', pending: 'info' };
export const FILTERS = ['all', 'full', 'no_qr', 'no_bill', 'missing', 'approved'] as const;
export type Filter = (typeof FILTERS)[number];
export const inFilter = (s: QrShop, x: Filter): boolean => x === 'all' || s.groups.includes(x);
/** Tỷ lệ cửa hàng đã gửi đủ hai ảnh, làm tròn xuống: chưa xong hết thì không hiện 100%. */
export const progress = (shops: readonly QrShop[]): number => (shops.length ? Math.floor((shops.filter((s) => inFilter(s, 'full')).length * 100) / shops.length) : 0);
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
/** Tìm theo mã, quầy, tên trên phiếu, số tài khoản, chủ tài khoản, người gửi, số điện thoại; không cần gõ dấu. */
export function searchShops(shops: readonly QrShop[], x: Filter, q: string): QrShop[] {
  const want = plain(q.trim());
  return shops.filter((s) => inFilter(s, x) && (want === '' || plain([s.branch, ...s.counters, ...(s.config ? [s.config.bill_shop_name, s.config.account_number, s.config.account_holder, s.config.submitter_name, s.config.contact_phone, s.config.bill_phone, s.config.bank_name] : [])].join(' ')).includes(want)));
}
