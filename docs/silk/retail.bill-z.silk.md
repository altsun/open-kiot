---
silk: bizcity_silk_thread@1
id: retail.bill-z
title: Bill Z: hàng tặng không lên hoá đơn thuế
intent: Hàng tặng 0đ bằng mã không gửi thuế in thành phiếu riêng đi kèm đơn, để hoá đơn thuế chỉ có hàng khách mua và tồn thuế không lệch.
keywords: [bill Z, hàng tặng, quà không gửi thuế, hoá đơn thuế, tồn thuế]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: c4d1c7eb67557f042d686df642c23b4397680e54
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-Z); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Bill Z: hàng tặng không lên hoá đơn thuế

## Ý định

Hàng tặng 0đ bằng mã không gửi thuế in thành phiếu riêng đi kèm đơn, để hoá đơn thuế chỉ có hàng khách mua và tồn thuế không lệch.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Dòng đi bill Z là dòng không gửi thuế, căn cứ duy nhất là cờ của mặt hàng hoặc cờ của dòng quà, không đọc chữ cuối mã | `packages/retail-kernel/src/bill-z.ts#splitBillZ` |
| R02 | Có một dòng không gửi thuế mà thu tiền thì cả đơn không tách bill Z; dòng đó ở bill chính và không lên hoá đơn | `packages/retail-kernel/src/bill-z.ts#splitBillZ` |
| R03 | Chỉ quà 0đ được đưa sang bill Z, và đơn có hàng tặng Z phải có hàng mua có tiền | `packages/retail-kernel/src/bill-z.ts#assertBillZ` |
| R04 | Mã bill Z là mã đơn cộng chữ Z, không lấy số mới | `packages/retail-kernel/src/bill-z.ts#billZCode` |
| R05 | Quà dùng mã còn gửi thuế thì báo thu ngân; cửa hàng bật chặn thì không chốt được đơn | `apps/api/src/ban-hang/bill-z.ts#checkBillZ` · `packages/retail-kernel/src/bill-z.ts#giftTaxOffenders` |
| R06 | Sau khi bán, dòng 0đ của đơn đã hoàn tất chuyển được sang bill Z, một chiều, có vết người chuyển; tiền và tồn không đổi | `apps/api/src/ban-hang/bill-z.ts#moveLineToZ` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/bill-z.ts`
- `apps/api/src/ban-hang/bill-z.ts`
