// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:58 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — MODEL thuần: đơn vừa bán có tự mở hộp hoá đơn không, có nút Hoá đơn VAT không. Theo open-pos@104b3075:react/src/features/einvoice/autoOpen.ts, checkout/ResultDialog.tsx.
import { buyerFault, type Einvoice, type Issuer } from './api';

type Of<K extends keyof Einvoice> = Pick<Einvoice, K>;
/** Tự mở sau thanh toán khi cửa hàng có hoá đơn điện tử; Kế toán phát hành cũng mở, để ghi người mua. Chưa biết nơi phát hành thì không mở. */
export const asksAfterPay = (issuer: Issuer | null): boolean => issuer === 'kiot' || issuer === 'accounting';
/** Đơn để Kế toán phát hành thì màn kết quả không có nút. */
export const hasVatButton = (x: Of<'issuer'>): boolean => x.issuer === 'kiot';
/** Gửi ngầm mà người mua sai: mở lại hộp để sửa. */
export const reopens = (x: Of<'issuer' | 'state' | 'code' | 'message'>): boolean => x.issuer === 'kiot' && buyerFault(x);
