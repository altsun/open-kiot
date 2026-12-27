---
silk: bizcity_silk_thread@1
id: retail.e-invoice
title: Hoá đơn điện tử của đơn bán tại cửa hàng
intent: Hoá đơn khai đúng số khách đã trả, đúng người mua, và không khai hàng không gửi thuế; thiếu thông tin thì báo đúng ô phải sửa trước khi phát hành.
keywords: [hoá đơn điện tử, HĐĐT, mã số thuế, người mua, số khai, e-invoice, bill Z]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 108ae6471eeb0582c03820e381a9a6cb37ef7899
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.line-money, retail.bill-z]
contributors: [gh:H-Joyy]
---

<!-- [2026-12-27 05:09 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT; trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Hoá đơn điện tử của đơn bán tại cửa hàng

## Ý định

Hoá đơn khai đúng số khách đã trả, đúng người mua, và không khai hàng không gửi thuế; thiếu thông tin thì báo đúng ô phải sửa trước khi phát hành.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Số khai một dòng tính theo ĐVT bán: đơn giá chưa thuế 2 số lẻ, tiền chưa thuế là đơn giá nhân số lượng tròn đồng, gồm thuế đúng bằng số khách trả, thuế nhận phần lệch; có thể lệch sổ sách 1 đồng tiền hàng | `packages/retail-kernel/src/hoa-don.ts#invoiceLine` |
| R02 | Hàng thuế 0% hoặc không chịu thuế thì đơn giá làm tròn lên, hoá đơn không khai thấp hơn số đã thu | `packages/retail-kernel/src/hoa-don.ts#invoiceLine` |
| R03 | Có mã số thuế thì phải có tên người mua thật và địa chỉ; mã 12 số phải có email; không có mã thì không đòi gì; xét theo thứ tự ô để sửa từ trên xuống | `packages/retail-kernel/src/hoa-don.ts#buyerProblem` |
| R04 | Hàng không gửi thuế, quà của hàng dưới 24 tháng và quà cả đơn khi đơn có hàng đó thì không lên hoá đơn và không bật lại được; dòng có tiền luôn lên; quà chưa rõ hàng chính thì không tự bỏ | `packages/retail-kernel/src/hoa-don.ts#reviewLine` |

## Khác biệt đã biết

- POS cũ tính số thực rồi bù sai số; Kiot tính số nguyên. 3.000 dòng do mã PHP của hệ cũ tính ra cùng số.
- Hàng không gửi thuế mà có thu tiền cũng không lên hoá đơn (như `hoanganh8389/open-ketoan:sales.no-invoice-lines`); POS cũ chỉ cho mã này đi với giá 0 đồng.
- Chưa có: phát hành, gửi lại, hoá đơn điều chỉnh, màn theo dõi. Mặt hàng chưa có trường nhóm tuổi nên máy chủ chưa biết hàng dưới 24 tháng.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | khớp từng đồng 3.000 dòng do mã PHP của hệ cũ tính |
| R01 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | đơn giá 2 số lẻ, chưa thuế dựng lại từ đơn giá, thuế nhận phần lệch |
| R01 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | khai theo ĐVT bán: một vỉ 4 là một, không quy ra hộp |
| R02 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | thuế 0% và không chịu thuế: đơn giá làm tròn lên, không khai thấp hơn số đã thu |
| R03 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | không mã số thuế: không đòi gì, chỉ báo email gõ sai |
| R03 | negative | `packages/retail-kernel/test/hoa-don.test.ts` | có mã: thiếu tên thật, thiếu địa chỉ, xét theo thứ tự ô |
| R03 | negative | `packages/retail-kernel/test/hoa-don.test.ts` | căn cước 12 số bắt buộc email; doanh nghiệp thì không, nhưng gõ là phải đúng |
| R04 | negative | `packages/retail-kernel/test/hoa-don.test.ts` | hàng không gửi thuế: bỏ và khoá, kể cả có tiền |
| R04 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | quà gắn với hàng dưới 24 tháng: bỏ và khoá; chưa rõ hàng chính thì không tự bỏ |
| R04 | positive | `packages/retail-kernel/test/hoa-don.test.ts` | dòng 0 đồng khác: bật tắt được, nhớ lần trước; dòng có tiền luôn gửi |

## Nguồn

- `packages/retail-kernel/src/hoa-don.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:react/packages/pos-core/src/tax.ts` (số khai), `hoanganh8389/open-pos@104b3075:react/packages/pos-core/src/einvoice.ts` (người mua, dòng gửi thuế), `hoanganh8389/open-pos@104b3075:react/scripts/spike-thue/php-results.json` (số đối chứng)
