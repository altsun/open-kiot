// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:45 PM Johnny Chu - Chu Hoàng Anh] P5-QUATHUE — MODEL công tắc chặn tặng mã có gửi thuế; luật chặn nằm ở máy chủ (L2-Z). PORT open-pos@104b3075:functions/class-tgs-pos-gift-tax-guard.php:22-30 (chỉ nhắc là mặc định).
import { newId, type KeyedCall } from '../http';

export const giftTaxApi = (call: KeyedCall) => ({
  get: async (): Promise<boolean> => ((await call('kiot.sale-rule.get', {}, { timeoutMs: 10_000 })) as { gift_tax_block: boolean }).gift_tax_block,
  save: async (gift_tax_block: boolean, reason: string): Promise<boolean> => ((await call('kiot.sale-rule.set', { gift_tax_block, reason }, { key: newId(), timeoutMs: 20_000 })) as { gift_tax_block: boolean }).gift_tax_block,
});
