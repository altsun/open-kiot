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
| R05 | Nút hoá đơn điện tử chỉ có ở đơn đã hoàn tất và khi Kiot phát hành; Kế toán phát hành thì không có nút; đã lên thuế thì chỉ còn xem | `apps/web/src/model/orders/list.ts#saleTaxOf` · `apps/web/src/view/orders/OrderTax.tsx#OrderTax` |

## Khác biệt đã biết

<!-- [2026-12-28 12:54 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL -->
- Chưa có phiếu bán do kế toán lập (BH10) trong danh sách, nên chưa có nguồn "Kế toán", chưa có dòng mờ chỉ xem.
- Hoá đơn đang chạy ngầm thì OpenPOS vẫn hiện nút gửi lại; Kiot hiện dấu đang gửi để không bấm gửi hai lần.
- Hộp hoá đơn mở chồng lên chi tiết đơn; bản PDF xem trong hộp đó, không có nút PDF riêng ở chi tiết đơn.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/web/e2e/don-hang-ql.e2e.ts` | nguồn bán, +Z, thu nợ vào cột đã thu; Excel đúng dòng đang lọc và dòng tổng; không có dòng thì báo |
| R01 | negative | `apps/web/test/order-list.test.ts` | đã thu và nợ: thu nợ sau tính vào đã thu, chuyển khoản chưa về là còn phải thu, đối trừ hàng trả là đã thu, đơn huỷ bằng 0 |
| R02 | positive | `apps/web/test/order-list.test.ts` | tệp Excel đúng các dòng đưa vào và dòng tổng; mã số 0 đầu còn nguyên, chữ như công thức vẫn là chữ, số lẻ không làm tròn |
| R02 | negative | `apps/web/e2e/don-hang-ql.e2e.ts` | nguồn bán, +Z, thu nợ vào cột đã thu; Excel đúng dòng đang lọc và dòng tổng; không có dòng thì báo |
| R03 | positive | `apps/web/test/order-list.test.ts` | tệp Excel đúng các dòng đưa vào và dòng tổng; mã số 0 đầu còn nguyên, chữ như công thức vẫn là chữ, số lẻ không làm tròn |
| R03 | negative | `apps/web/test/order-list.test.ts` | ô số chỉ nhận chuỗi số; tên tệp theo khoảng ngày và giờ xuất, ngày bỏ trống thì bỏ |
| R04 | positive | `apps/web/e2e/don-hang-ql.e2e.ts` | quá nhiều đơn: báo tổng số đơn và số đã tải |
| R04 | negative | `apps/web/test/order-list.test.ts` | gửi nguồn bán cho máy chủ ở mọi trang, giữ tổng số đơn của cả bộ lọc |
| R05 | positive | `apps/web/e2e/don-hang-ql.e2e.ts` | hoá đơn từ chi tiết đơn: gửi, người mua sai thì sửa ngay trong hộp, xong có dấu; Kế toán phát hành thì không có nút |
| R05 | negative | `apps/web/test/order-list.test.ts` | nút hoá đơn: chỉ khi Kiot phát hành; đã xong thì không còn nút gửi |

## Nguồn

- `apps/web/src/model/orders/list.ts`
- `apps/web/src/model/xlsx.ts`
- `apps/web/src/model/orders/api.ts`
- `apps/web/src/view/orders/OrderTax.tsx`
