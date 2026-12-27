---
silk: bizcity_silk_thread@1
id: retail.gift-stock
title: Kho quà riêng của chi nhánh
intent: Hàng tặng xuất và nhập ở kho quà riêng khi chi nhánh có kho đó, để tồn hàng bán và chứng từ Kế toán không lẫn hàng khuyến mại.
keywords: [kho-qua, KKM, qua-tang, khuyen-mai, ton-kho, gift-stock]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 078add406cc279a8bbaedcb23a2e3f224f6b1361
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.promotion, retail.stock-transfer]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-KHO-QUA); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Kho quà riêng của chi nhánh

## Ý định

Hàng tặng xuất và nhập ở kho quà riêng khi chi nhánh có kho đó, để tồn hàng bán và chứng từ Kế toán không lẫn hàng khuyến mại.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Chi nhánh có kho quà đang dùng thì mọi dòng quà (khuyến mại, đổi điểm, quà tay, món rẻ nhất) trừ kho quà, dòng bán trừ kho bán; không có thì tất cả trừ kho bán | `apps/api/src/kho-qua/kho.ts#khoQua` · `apps/api/src/kho-qua/tru.ts#truDon` · `db/migrations/0268_kiot_kho_qua.sql` |
| R02 | Quà khuyến mại kẹp theo tồn kho quà và không trừ số cùng mã đang bán trong giỏ; không có kho quà thì hàng cùng mã đang bán được giữ trước | `packages/retail-kernel/src/promo/gifts.ts#buildGifts` |
| R03 | Kho quà không được là kho bán của quầy hay kho hàng trả lại; khai sai thì đơn có quà và phiếu trả quà nguyên vẹn bị chặn kèm lý do, đơn không quà vẫn bán | `apps/api/src/kho-qua/kho.ts#khoQuaSai` · `apps/api/src/kho-qua/kiem.ts#registerGiftKhoValidator` |
| R04 | Huỷ đơn trả quà về đúng kho đã xuất; trả hàng thì quà nguyên vẹn về kho quà của chi nhánh nhận trả, quà lỗi về kho hàng trả lại | `apps/api/src/ban-hang/lap-phieu-tra.ts#createReturn` |
| R05 | Bán, đổi, trả, huỷ, chuyển kho khoá tồn theo cùng một thứ tự: mã kho rồi mặt hàng | `apps/api/src/kho-qua/kho.ts#canTru` |
| R06 | Người đứng quầy chuyển được hàng từ kho bán sang kho quà của chi nhánh mình: số lượng lớn hơn 0 và không quá tồn kho bán, kể cả khi cửa hàng cho bán âm; phiếu nhận luôn | `apps/api/src/kho-qua/actions.ts#giftTransferAction` |
| R07 | Chi nhánh có kho quà thì chứng từ bán nêu kho ở từng dòng, chứng từ trả nêu kho ở dòng quà và dòng hàng lỗi; đơn lập trước khi khai kho quà giữ nguyên, không nêu kho | `apps/api/src/kho-qua/kho.ts#khoSo` · `apps/api/src/ke-toan/chung-tu.ts#toSaleDocument` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4

## Nguồn

- `apps/api/src/kho-qua/kho.ts`
- `apps/api/src/kho-qua/tru.ts`
- `db/migrations/0268_kiot_kho_qua.sql`
- `packages/retail-kernel/src/promo/gifts.ts`
- `apps/api/src/kho-qua/kiem.ts`
- `apps/api/src/ban-hang/lap-phieu-tra.ts`
- `apps/api/src/kho-qua/actions.ts`
- `apps/api/src/ke-toan/chung-tu.ts`
