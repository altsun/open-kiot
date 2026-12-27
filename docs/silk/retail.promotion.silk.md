---
silk: bizcity_silk_thread@1
id: retail.promotion
title: Khuyến mại, combo và mã giảm giá tại quầy
intent: Máy tính khuyến mại cho cả giỏ: chương trình nào được áp, giảm bao nhiêu ở từng dòng, tặng mấy món; hai chương trình không giảm chồng lên nhau và quà không vượt mức hay vượt tồn.
keywords: [khuyến mại, promotion, combo, mã giảm giá, voucher, quà tặng, mua X tặng Y]
version: 0.2.0
language: vi
repo: hoanganh8389/open-kiot
commit: a47fe3f2f585863760ff99d83704e749b671f21e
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
| R08 | Chốt đơn tính lại khuyến mại ở máy chủ từ lựa chọn của thu ngân, không tự chọn thêm; lựa chọn không còn đúng, mã hỏng hoặc kết quả khác màn hình thì từ chối cả đơn | `apps/api/src/ban-hang/khuyen-mai.ts#promote` · `apps/api/src/ban-hang/lap-don.ts#confirmSale` |
| R09 | Lượt dùng của mã giảm giá đếm từ các đơn chưa huỷ, nên huỷ đơn là trả lại lượt; hai quầy cùng dùng lượt cuối thì chỉ một đơn được | `apps/api/src/khuyen-mai/nap.ts#loadPrograms` |
| R10 | Quà vào đơn thành dòng giá 0 và trừ tồn; món rẻ nhất tách khỏi chính dòng bán nên tổng số lượng không đổi, và khoản giảm không quá tiền phần còn bán; đơn chụp mã và tên chương trình lúc bán | `packages/retail-kernel/src/promo/lines.ts#promoOrderLines` · `apps/api/src/ban-hang/khuyen-mai.ts#insertPromoUses` |

## Khác biệt đã biết

<!-- [2026-12-27 12:43 PM Johnny Chu - Chu Hoàng Anh] L2-KM1 -->
- POS tính bằng số thực: khoản giảm đúng nửa đồng có lúc tròn xuống (thiếu 1 đồng, 14/100.000 giỏ khi dò). Kiot tính bằng bigint nên luôn tròn lên.
- Dòng cân lẻ tiền (4,25 kg × 110.727) giảm 100%: POS ghi giảm 470.590, lớn hơn tiền dòng 0,25 đồng; Kiot giảm đúng 470.589,75. Tổng phải trả như nhau.
- Chưa port: giá theo lô, lọc theo hạn dùng, hạng thành viên, hạn mức số lượng, combo giá cố định theo bộ. Chưa nối vào báo giá và chốt đơn.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586
- gh:H-Joyy — làm ra R08–R10 trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: 0.2.0, thêm R08–R10 — hồi cứu (retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b). Ghim lại `a47fe3f2f`.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | trong thời gian, đúng cửa hàng, đang bật mới áp |
| R01 | positive | `packages/retail-kernel/test/promo-giam-gia.test.ts` | khung giờ tính cả hai đầu và chạy được qua đêm |
| R02 | positive | `packages/retail-kernel/test/promo-giam-gia.test.ts` | chia tiền voucher theo thành tiền, dư 1 đồng vào mã nhỏ trước, tổng đúng bằng tiền voucher |
| R02 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | giảm tiền mỗi bộ không quá tiền dòng |
| R03 | positive | `packages/retail-kernel/test/promo-giam-gia.test.ts` | nhiều bậc %: lấy bậc số lượng cao nhất đạt được |
| R03 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | dòng giảm tay không nhận khuyến mại nhưng vẫn tính vào tổng đơn |
| R04 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | hai chương trình trùng mã chỉ cùng áp khi cả hai cho cộng dồn |
| R05 | positive | `packages/retail-kernel/test/promo-giam-gia.test.ts` | một mã có hai chương trình giảm: tự chọn chương trình tạo sau, chương trình kia bị khoá |
| R05 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | giữ lựa chọn của thu ngân; bỏ chọn rồi thì không tự chọn lại |
| R06 | negative | `packages/retail-kernel/test/promo-qua.test.ts` | thu ngân hạ được số quà, không vượt mức chương trình |
| R06 | detects | `packages/retail-kernel/test/promo-qua.test.ts` | quà không vượt tồn; hàng cùng mã đang bán dùng trước |
| R06 | positive | `packages/retail-kernel/test/promo-qua.test.ts` | kho quà chung: doanh thu của đơn chỉ được tính cho một lần quà, chương trình nào cũng tiêu từ đó |
| R07 | negative | `packages/retail-kernel/test/promo-giam-gia.test.ts` | mỗi lý do từ chối có mã riêng |
| R07 | detects | `packages/retail-kernel/test/promo-giam-gia.test.ts` | mã nhập tay thắng dòng tự áp của cùng chương trình: không giảm hai lần |

## Nguồn

- `packages/retail-kernel/src/promo/gate.ts`
- `packages/retail-kernel/src/promo/calc.ts`
- `packages/retail-kernel/src/promo/compute.ts`
- `packages/retail-kernel/src/promo/evaluate.ts`
- `packages/retail-kernel/src/promo/select.ts`
- `packages/retail-kernel/src/promo/gifts.ts`
- `packages/retail-kernel/src/promo/pool.ts`
- `apps/api/src/ban-hang/khuyen-mai.ts`
- `apps/api/src/ban-hang/lap-don.ts`
- `apps/api/src/khuyen-mai/nap.ts`
- `packages/retail-kernel/src/promo/lines.ts`
