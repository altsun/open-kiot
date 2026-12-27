---
silk: bizcity_silk_thread@1
id: retail.promotion
title: Khuyến mại, combo và mã giảm giá tại quầy
intent: Máy tính khuyến mại cho cả giỏ: chương trình nào được áp, giảm bao nhiêu ở từng dòng, tặng mấy món; hai chương trình không giảm chồng lên nhau và quà không vượt mức hay vượt tồn.
keywords: [khuyến mại, promotion, combo, mã giảm giá, voucher, quà tặng, mua X tặng Y]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 2764e197aac59dc4cb0cd0a2ba6ec6cf17035753
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-KM1); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Khuyến mại, combo và mã giảm giá tại quầy

## Ý định

Máy tính khuyến mại cho cả giỏ: chương trình nào được áp, giảm bao nhiêu ở từng dòng, tặng mấy món; hai chương trình không giảm chồng lên nhau và quà không vượt mức hay vượt tồn.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Chương trình chỉ áp khi đang bật, trong thời gian, đúng cửa hàng, đúng thứ và khung giờ (tính cả hai đầu, chạy được qua đêm), đủ điều kiện đơn và khách | `packages/retail-kernel/src/promo/gate.ts#runningPrograms` · `packages/retail-kernel/src/promo/gate.ts#onSchedule` · `packages/retail-kernel/src/promo/gate.ts#headerMatches` |
| R02 | Tiền giảm của mỗi chương trình làm tròn về đồng một lần rồi chia vào các dòng theo thành tiền; đồng dư cho phần lẻ lớn nhất; tổng các dòng luôn bằng khoản giảm, một dòng không giảm quá tiền của nó | `packages/retail-kernel/src/promo/calc.ts#allocate` · `packages/retail-kernel/src/promo/compute.ts#computePromotions` |
| R03 | Nhiều bậc cho một mã hàng thì chỉ lấy bậc số lượng cao nhất đạt được; dòng thu ngân đã giảm tay không nhận khuyến mại nhưng vẫn tính vào tổng đơn | `packages/retail-kernel/src/promo/evaluate.ts#evaluateProgram` |
| R04 | Hai chương trình đụng cùng mã hàng chỉ cùng áp khi cả hai đều cho cộng dồn; quà theo tổng đơn đụng với mọi chương trình | `packages/retail-kernel/src/promo/select.ts#blockedReason` |
| R05 | Máy chỉ tự chọn chương trình giảm giá, và chọn chương trình tạo sau cùng; quà do thu ngân chọn; đã bỏ chọn thì không tự chọn lại | `packages/retail-kernel/src/promo/select.ts#autoSelect` |
| R06 | Số quà = số nhỏ nhất trong mức chương trình cho, số thu ngân hạ tay, phần kho quà chung còn lại và tồn sau khi trừ hàng cùng mã đang bán | `packages/retail-kernel/src/promo/gifts.ts#buildGifts` · `packages/retail-kernel/src/promo/pool.ts#allocatePool` |
| R07 | Mã giảm giá phải nhập mới áp, kiểm hết lượt của chương trình và của khách; mã nhập tay thắng dòng tự áp của cùng chương trình nên không giảm hai lần | `packages/retail-kernel/src/promo/compute.ts#computePromotions` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/promo/gate.ts`
- `packages/retail-kernel/src/promo/calc.ts`
- `packages/retail-kernel/src/promo/compute.ts`
- `packages/retail-kernel/src/promo/evaluate.ts`
- `packages/retail-kernel/src/promo/select.ts`
- `packages/retail-kernel/src/promo/gifts.ts`
- `packages/retail-kernel/src/promo/pool.ts`
