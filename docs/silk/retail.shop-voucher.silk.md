---
silk: bizcity_silk_thread@1
id: retail.shop-voucher
title: Voucher của cửa hàng và của hãng tại quầy
intent: Cửa hàng phát voucher cho khách rồi khách dùng ở quầy: voucher cửa hàng là chiết khấu, voucher hãng là khoản hãng trả thay. Mỗi mã dùng một lần, đúng khách, đúng hạn, và thu hồi được khi khách trả hàng đã làm phát sinh voucher.
keywords: [voucher, phiếu giảm giá, voucher hãng, gift voucher, coupon một lần, lần mua sau, phát voucher, thu hồi voucher]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 7fe4bfad5b8ea1c1b13f28091644b402645a10ff
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-VOUCHER); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Voucher của cửa hàng và của hãng tại quầy

## Ý định

Cửa hàng phát voucher cho khách rồi khách dùng ở quầy: voucher cửa hàng là chiết khấu, voucher hãng là khoản hãng trả thay. Mỗi mã dùng một lần, đúng khách, đúng hạn, và thu hồi được khi khách trả hàng đã làm phát sinh voucher.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mã voucher chỉ dùng được một lần, đúng khách được phát (mã theo lô thì khách nào cũng được nhưng phải chọn khách), trong hạn, đúng cửa hàng, đủ đơn tối thiểu, không quá số mã mỗi khách | `packages/retail-kernel/src/shop-voucher.ts#shopVoucherBlock` · `apps/api/src/voucher/tren-don.ts#recordVouchers` |
| R02 | Voucher cửa hàng trừ sau khuyến mại và voucher đổi điểm, chia vào dòng áp dụng, phần dư mất; hết tiền để trừ thì báo, không dùng mã đó | `packages/retail-kernel/src/shop-voucher.ts#planShopVouchers` |
| R03 | Phần trăm tính trên tiền áp dụng trước mọi voucher, tròn nửa lên, kẹp mức tối đa | `packages/retail-kernel/src/shop-voucher.ts#planShopVouchers` |
| R04 | Voucher hãng là một dòng thanh toán: doanh thu và thuế giữ nguyên, khách trả phần còn lại, không ai đổi được hình thức của dòng đó | `apps/api/src/voucher/tren-don.ts#brandPayments` · `apps/api/src/ban-hang/lap-don.ts#confirmSale` |
| R05 | Đợt đã phát mã thì mức giảm, phạm vi, người phát và đơn tối thiểu không đổi được; đợt đã ngừng hoặc hết hạn không phát thêm | `apps/api/src/voucher/dot-phat.ts#saveCampaign` · `apps/api/src/voucher/dot-phat.ts#issueCodes` |
| R06 | Voucher lần mua sau phát khi đơn hoàn tất và khách mua đủ số lượng hàng khai; trả hàng còn dưới mức đó thì mã chưa dùng bị thu hồi, mã đã dùng giữ nguyên | `packages/retail-kernel/src/shop-voucher.ts#autoCampaigns` · `apps/api/src/voucher/tren-don.ts#issueAuto` · `apps/api/src/voucher/tren-don.ts#revokeForReturn` |
| R07 | Huỷ đơn chờ tiền thì mã đã dùng trở lại còn dùng được, và phần voucher hãng không tính vào tiền trả lại khách | `apps/api/src/voucher/tren-don.ts#releaseVouchers` · `apps/api/src/voucher/tren-don.ts#paidByCustomer` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/shop-voucher.ts`
- `apps/api/src/voucher/tren-don.ts`
- `apps/api/src/ban-hang/lap-don.ts`
- `apps/api/src/voucher/dot-phat.ts`
