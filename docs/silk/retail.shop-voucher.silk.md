---
silk: bizcity_silk_thread@1
id: retail.shop-voucher
title: Voucher của cửa hàng và của hãng tại quầy
intent: Cửa hàng phát voucher cho khách rồi khách dùng ở quầy: voucher cửa hàng là chiết khấu, voucher hãng là khoản hãng trả thay. Mỗi mã dùng một lần, đúng khách, đúng hạn, và thu hồi được khi khách trả hàng đã làm phát sinh voucher.
keywords: [voucher, phiếu giảm giá, voucher hãng, gift voucher, coupon một lần, lần mua sau, phát voucher, thu hồi voucher]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 63272f37eba0477a8c3c26846205dc3e54c0a91e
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

<!-- [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — đọc lại và ghim 63272f37e: màn bán dùng R01 đến R04, R06; luật không đổi -->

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

## Khác biệt đã biết

<!-- [2026-12-27 06:07 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER -->
- Kế toán đánh dấu mã đã dùng và phát mã khi nhận sự kiện đơn, đơn chờ tiền không giữ mã; Kiot ghi trong giao dịch của đơn và giữ mã từ lúc lập đơn chờ, nên một mã không vào hai đơn.
- Phạm vi áp dụng khai theo mặt hàng; Kiot chưa có nhãn hàng nên không khai được theo nhãn.
- Trả hàng của đơn có voucher hãng: hoàn đủ tiền dòng hàng như POS, kể cả phần hãng trả thay.
- Mã không dùng được thì màn bán báo lý do, đơn bán tiếp không có mã đó, như POS cũ.
- Chưa có màn quản lý đợt phát.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/shop-voucher.test.ts` | đúng khách theo SĐT hoặc mã khách; mã lô ai cầm cũng dùng |
| R01 | negative | `packages/retail-kernel/test/shop-voucher.test.ts` | đã dùng, thu hồi, đợt ngừng, chưa tới ngày, hết hạn, khác cửa hàng, quá số mã mỗi khách, đơn chưa đủ, không có hàng áp dụng |
| R01 | detects | `apps/api/test/voucher.test.ts` | mỗi khách dùng tối đa số mã của đợt, tính cả trong một đơn và khi hai quầy bán cùng lúc; khác cửa hàng thì không dùng |
| R02 | positive | `packages/retail-kernel/test/shop-voucher.test.ts` | voucher cửa hàng chia vào dòng áp dụng, tối đa phần còn lại; mã sau không còn gì để trừ thì báo |
| R02 | negative | `apps/api/test/voucher.test.ts` | voucher cửa hàng giảm vào dòng sau khuyến mại; báo voucher khách đang có kèm lý do; mỗi mã một lần, đúng khách |
| R03 | positive | `packages/retail-kernel/test/shop-voucher.test.ts` | phần trăm tính trên tiền trước mọi voucher, tròn nửa lên, kẹp mức tối đa |
| R04 | positive | `apps/api/test/voucher.test.ts` | voucher hãng là dòng thanh toán: doanh thu giữ nguyên, khách trả phần còn lại; không sửa được hình thức của dòng đó |
| R04 | negative | `packages/retail-kernel/test/shop-voucher.test.ts` | voucher hãng là một dòng thanh toán, trừ sau voucher cửa hàng dù đứng trước; thiếu hình thức thì không dùng |
| R05 | negative | `apps/api/test/voucher.test.ts` | đợt khai sai bị báo đúng chỗ; thu ngân không quản lý được; mã đợt không trùng; đã phát mã thì khoá mức giảm |
| R06 | positive | `apps/api/test/voucher.test.ts` | mua đủ số lượng thì tự phát cho SĐT của khách; trả còn dưới mức hoặc trả hết thì thu hồi mã chưa dùng, mã đã dùng giữ nguyên |
| R07 | positive | `apps/api/test/voucher.test.ts` | đơn chờ tiền QR giữ mã, phần voucher hãng tính là đã thu; huỷ đơn thì mã dùng lại được |
| R04 | positive | `apps/api/test/ke-toan-voucher-hang.test.ts` | hai voucher hãng khai hai mã khác nhau, một dòng VOUCHER thu ngân nhập và tiền mặt: chứng từ gửi đi có đúng bốn khoản, đúng mã; sửa hình thức tiền mặt rồi gửi lại vẫn đúng |
| R04 | detects | `apps/api/test/ke-toan-voucher-hang.test.ts` | gõ lại mã voucher hãng thành dòng thanh toán VOUCHER thì không chốt được đơn |
| R01 | negative | `apps/web/e2e/voucher.e2e.ts` | nhập mã lô: giảm phần trăm có mức tối đa, chưa đủ đơn tối thiểu thì báo mà không áp; quầy khác vừa dùng thì đơn bị từ chối kèm hướng xử lý; đổi khách thì bỏ mã; mua đủ thì phát mã lần sau |
| R02 | positive | `apps/web/e2e/voucher.e2e.ts` | voucher của khách: dùng voucher cửa hàng và voucher hãng ở một đơn, khách trả phần còn lại; bill ghi cả hai; mã đã dùng thì báo ở đơn nào; hãng trả hết thì không thu tiền |
| R03 | positive | `apps/web/e2e/voucher.e2e.ts` | nhập mã lô: giảm phần trăm có mức tối đa, chưa đủ đơn tối thiểu thì báo mà không áp; quầy khác vừa dùng thì đơn bị từ chối kèm hướng xử lý; đổi khách thì bỏ mã; mua đủ thì phát mã lần sau |
| R04 | positive | `apps/web/e2e/voucher.e2e.ts` | voucher của khách: dùng voucher cửa hàng và voucher hãng ở một đơn, khách trả phần còn lại; bill ghi cả hai; mã đã dùng thì báo ở đơn nào; hãng trả hết thì không thu tiền |
| R06 | positive | `apps/web/e2e/voucher.e2e.ts` | nhập mã lô: giảm phần trăm có mức tối đa, chưa đủ đơn tối thiểu thì báo mà không áp; quầy khác vừa dùng thì đơn bị từ chối kèm hướng xử lý; đổi khách thì bỏ mã; mua đủ thì phát mã lần sau |

## Nguồn

- `packages/retail-kernel/src/shop-voucher.ts`
- `apps/api/src/voucher/tren-don.ts`
- `apps/api/src/ban-hang/lap-don.ts`
- `apps/api/src/voucher/dot-phat.ts`
