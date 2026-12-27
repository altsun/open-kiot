---
silk: bizcity_silk_thread@1
id: retail.order-list
title: Danh sách đơn hàng để đối chiếu
intent: Người quản lý lọc được đơn theo ngày, trạng thái, nguồn bán và từng cột, thấy đúng tiền đã thu và còn nợ của phần đang lọc, và lấy đúng phần đó ra Excel.
keywords: [danh sách đơn hàng, xuất Excel đơn hàng, lọc đơn, đã thu còn nợ, dòng cộng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 69119743b2a2ce4d4ddd7ebe50f5a28b4c22e9a4
updated: 2026-12-28
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-DHQL); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Danh sách đơn hàng để đối chiếu

## Ý định

Người quản lý lọc được đơn theo ngày, trạng thái, nguồn bán và từng cột, thấy đúng tiền đã thu và còn nợ của phần đang lọc, và lấy đúng phần đó ra Excel.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đã thu là tổng tiền trừ phần còn phải thu; còn phải thu là nợ còn lại sau các lần thu cộng phần chuyển khoản chưa về; đơn huỷ thì cả hai bằng 0 | `apps/web/src/model/orders/list.ts#paidOf` · `apps/web/src/model/orders/list.ts#owedOf` |
| R02 | Dòng cộng và tệp Excel chỉ tính các đơn đang lọc, cộng bằng số nguyên trên chuỗi tiền của máy chủ | `apps/web/src/model/orders/list.ts#sumsOf` · `apps/web/src/model/orders/list.ts#orderSheet` |
| R03 | Trong tệp Excel, chữ người dùng gõ luôn là ô chữ, không bao giờ thành công thức; số điện thoại giữ số 0 đầu; tiền là ô số cộng được | `apps/web/src/model/xlsx.ts#writeBook` |
| R04 | Khoảng ngày nhiều đơn hơn mức tải thì nói rõ có bao nhiêu đơn và mới tải bao nhiêu | `apps/web/src/model/orders/api.ts#ordersApi` |
| R05 | Nút hoá đơn điện tử chỉ có ở đơn đã hoàn tất và khi Kiot phát hành; Kế toán phát hành thì không có nút; đã lên thuế thì chỉ còn xem | `apps/web/src/model/orders/list.ts#saleTaxOf` · `apps/web/src/view/orders/SaleTax.tsx#SaleTax` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/web/src/model/orders/list.ts`
- `apps/web/src/model/xlsx.ts`
- `apps/web/src/model/orders/api.ts`
- `apps/web/src/view/orders/SaleTax.tsx`
