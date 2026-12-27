---
silk: bizcity_silk_thread@1
id: retail.sale-receipt
title: Bill bán hàng in từ đơn đã lưu
intent: Bill in lúc bán và in lại sau này cùng một nội dung, lấy từ số tiền máy chủ đã lưu của đơn, để khách, quầy và kế toán nhìn cùng một con số.
keywords: [bill, in lại bill, phiếu bán hàng, biên lai, receipt, thuế theo thuế suất, che số điện thoại, còn nợ, đối trừ, POS]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 1f7adf1eac179381ec747d9b556dc891c9081aef
updated: 2026-12-27
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.line-money, retail.sell-on-credit]
---

<!-- sinh bằng silk.mjs new (việc L1-BILL); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Bill bán hàng in từ đơn đã lưu

## Ý định

Bill in lúc bán và in lại sau này cùng một nội dung, lấy từ số tiền máy chủ đã lưu của đơn, để khách, quầy và kế toán nhìn cùng một con số.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Bill và bill in lại dựng từ đơn đã lưu, không tính lại theo giá hay danh mục hiện tại | `apps/web/src/model/print/bill.ts#buildBill` · `apps/web/src/controller/print/useBill.ts#useBill` |
| R02 | Thuế in gộp theo từng thuế suất tăng dần, cộng các dòng bằng tổng thuế của đơn; 0% và không chịu thuế không in | `apps/web/src/model/print/bill.ts#taxRows` |
| R03 | Đơn ghi nợ in phần đã trả và Còn nợ, không in tiền trả lại; hàng trả đối trừ là một dòng riêng; chỉ ghi Chưa thanh toán khi không thu và không đối trừ gì | `apps/web/src/model/print/bill.ts#buildBill` |
| R04 | Số điện thoại khách trên bill chỉ hiện 4 số cuối | `apps/web/src/model/print/bill.ts#maskPhone` |
| R05 | Tên thu ngân trên bill in lại là người đã lập đơn; không biết chắc thì bỏ dòng, không ghi tên người đang in | `apps/web/src/controller/print/useBill.ts#cashierOf` |

## Nguồn

- `apps/web/src/model/print/bill.ts`
- `apps/web/src/controller/print/useBill.ts`
