---
silk: bizcity_silk_thread@1
id: retail.invoiced-stock
title: Tồn có hoá đơn và phần Z ở quầy
intent: Quầy chỉ bán hàng có hoá đơn đầu vào, thấy ngay còn bao nhiêu bán được và bao nhiêu chỉ dùng làm quà bill Z, kể cả khi Kế toán chưa ghi kịp đơn vừa bán.
keywords: [ton-hoa-don, ton-z, bill-z, chan-ban, invoiced-stock]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 2f245363c99d1f2625647c5fe46b4b12a5d37b25
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.bill-z, retail.gift-stock]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-TON-Z); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Tồn có hoá đơn và phần Z ở quầy

## Ý định

Quầy chỉ bán hàng có hoá đơn đầu vào, thấy ngay còn bao nhiêu bán được và bao nhiêu chỉ dùng làm quà bill Z, kể cả khi Kế toán chưa ghi kịp đơn vừa bán.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Công tắc theo chi nhánh, mặc định tắt: tắt thì không hỏi Kế toán, không hiện phần Z, không chặn; chỉ người sửa được cấu hình bật tắt | `apps/api/src/ton-hoa-don/actions.ts#invoicedStockRuleSetAction` · `db/migrations/0292_kiot_ton_hoa_don.sql` |
| R02 | Tồn có hoá đơn bằng tồn tổng trừ phần không hoá đơn, phần không hoá đơn âm thì tính 0; dòng lên hoá đơn vượt số này thì không ra đơn và không ghi gì, các dòng cùng mã cộng lại | `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` · `apps/api/src/ton-hoa-don/so.ts#tonHoaDon` |
| R03 | Quà bill Z chỉ kiểm theo tồn tổng và dùng phần không hoá đơn trước; quà lên hoá đơn vẫn chỉ lấy phần có hoá đơn của kho quà | `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` |
| R04 | Đơn, phiếu trả, phiếu huỷ ở Kiot tính vào số ngay, đúng một lần, dù Kế toán đã ghi hay chưa; phiếu chưa rõ Kế toán ghi chưa thì mặt hàng của nó giữ số lần trước | `apps/api/src/ton-hoa-don/ghi-so.ts#ghiSo` · `apps/api/src/ton-hoa-don/so.ts#tonHoaDon` |
| R05 | Kiểm ở máy chủ khi đang giữ khoá tồn: nhiều quầy bán cùng lúc không vượt phần có hoá đơn | `apps/api/src/kho-qua/tru.ts#truDon` · `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` |
| R06 | Số cũ hơn 15 phút, chưa nối Kế toán, chưa lấy được số, hoặc chi nhánh không bán từ đúng một kho riêng thì không hiện và không chặn; lý do nằm ở mục cài đặt | `apps/api/src/ton-hoa-don/so.ts#HAN_PHUT` · `apps/api/src/ton-hoa-don/keo.ts#keoTonHoaDon` · `apps/web/src/model/settings/invoiced-rule.ts#ruleState` |
| R07 | Cột tồn của dòng bán ghi phần có hoá đơn, cạnh nó là phần không hoá đơn dạng (+6 Z), quy về đơn vị đang bán và làm tròn xuống; vượt thì tô đỏ trước khi thu tiền | `apps/web/src/model/sale/invoiced-stock.ts#sellableInvoiced` · `apps/web/src/model/sale/invoiced-stock.ts#zUnits` · `apps/web/src/view/sale/LinesTable.tsx` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Nguồn

- `apps/api/src/ton-hoa-don/actions.ts`
- `db/migrations/0292_kiot_ton_hoa_don.sql`
- `apps/api/src/ton-hoa-don/chan.ts`
- `apps/api/src/ton-hoa-don/so.ts`
- `apps/api/src/ton-hoa-don/ghi-so.ts`
- `apps/api/src/kho-qua/tru.ts`
- `apps/api/src/ton-hoa-don/keo.ts`
- `apps/web/src/model/settings/invoiced-rule.ts`
- `apps/web/src/model/sale/invoiced-stock.ts`
- `apps/web/src/view/sale/LinesTable.tsx`
