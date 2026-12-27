---
silk: bizcity_silk_thread@1
id: retail.counter-item
title: Mặt hàng ở quầy: tìm, đơn vị bán, giá và thuế của dòng
intent: Người bán gõ hay quét thế nào cũng ra đúng mặt hàng đứng đầu, thấy đúng đơn vị và giá bán được, và dòng hàng tự biết có lên hoá đơn hay không.
keywords: [tim-hang, ma-vach, don-vi-tinh, hang-noi-bo, khai-thue, counter-item]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 270c1ce146f19e01f3bf37940928ffd177a67eb1
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.bill-z, retail.line-money]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-DANH-MUC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Mặt hàng ở quầy: tìm, đơn vị bán, giá và thuế của dòng

## Ý định

Người bán gõ hay quét thế nào cũng ra đúng mặt hàng đứng đầu, thấy đúng đơn vị và giá bán được, và dòng hàng tự biết có lên hoá đơn hay không.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Kết quả tìm xếp: trùng mã hoặc mã vạch, mã bắt đầu bằng chuỗi gõ, tên đủ mọi từ (tên bắt đầu bằng từ đầu đứng trước), rồi mã có chứa; không phân biệt dấu và hoa thường, mặc định tối đa 20 dòng | `apps/api/src/ban-hang/doc.ts#findItems` |
| R02 | Một mặt hàng có nhiều mã vạch, kể cả một ô ghi nhiều mã cách nhau bằng dấu gạch chéo: quét mã nào cũng khớp tuyệt đối, thiếu số thì không | `apps/api/src/ban-hang/doc.ts#findItems` |
| R03 | Đơn vị bán được gồm đơn vị gốc và các đơn vị đang dùng; chưa khai đơn vị nào thì chỉ có đơn vị gốc theo giá niêm yết | `apps/api/src/ban-hang/nap.ts#loadItemHeads` |
| R04 | Hàng nội bộ bán 0đ ở mọi đơn vị, bỏ qua giá đã khai | `apps/api/src/ban-hang/nap.ts#loadItemHeads` · `db/migrations/0262_kiot_hang_noi_bo.sql` |
| R05 | Dòng lên hoá đơn chỉ khi mặt hàng vừa gửi lên thuế vừa khai thuế; hàng nội bộ thì không | `apps/api/src/ban-hang/nap.ts#loadItemHeads` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/ban-hang/doc.ts`
- `apps/api/src/ban-hang/nap.ts`
- `db/migrations/0262_kiot_hang_noi_bo.sql`
