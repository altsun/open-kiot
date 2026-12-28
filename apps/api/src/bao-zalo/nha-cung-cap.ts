// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:18 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — cửa ra nhóm Zalo. Hiện chỉ có đầu GIẢ LẬP: không gọi mạng, không cần tài khoản. Bản chạy thật chưa nối thì không có gì được gửi.
/** Zalo từ chối dứt khoát: tin chưa đi. Mọi lỗi khác coi là CHƯA RÕ. */
export class ZaloRejected extends Error {}
export interface ZaloProvider { readonly simulated: boolean; send(m: { group: string; text: string; /** Mã tin của Kiot, không đổi. */ ref: string }): Promise<void> }
export type ZaloFactory = (tenantId: string) => ZaloProvider | null;

/** Nhóm có đuôi .invalid thì từ chối, để thử đường gửi hỏng. */
export const simulatedZalo = (): ZaloProvider => ({ simulated: true, async send({ group }) { if (group.endsWith('.invalid')) throw new ZaloRejected('Nhóm không nhận tin (Zalo giả lập)'); } });

let connected: ZaloFactory | null = null;
/** Gắn đầu gửi lúc khởi động; trả hàm gỡ. */
export function registerZaloProvider(f: ZaloFactory): () => void { connected = f; return () => { connected = null; }; }
export const defaultZalo: ZaloFactory = (tenantId) => (connected ? connected(tenantId) : process.env.NODE_ENV === 'production' ? null : simulatedZalo());
