---
silk: bizcity_silk_thread@1
id: retail.shelf-layout
title: Sắp xếp kệ kiểm kho theo chi nhánh
intent: Mỗi chi nhánh có thứ tự kệ và thứ tự mã trong kệ của mình, để người kiểm kho đi đúng đường đi; chưa cấu hình thì danh sách như cũ.
keywords: [ke-kiem-kho, sap-xep-ke, thu-tu-kiem, shelf-layout, duong-di-kiem-kho]
version: 0.3.0
language: vi
repo: hoanganh8389/open-kiot
commit: 1feac161dc9a8c59036c04fee524173744c505b1
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-report, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-KE); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Sắp xếp kệ kiểm kho theo chi nhánh

## Ý định

Mỗi chi nhánh có thứ tự kệ và thứ tự mã trong kệ của mình, để người kiểm kho đi đúng đường đi; chưa cấu hình thì danh sách như cũ.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Kệ giữ thứ tự người dùng xếp; một mã chỉ nằm một chỗ, lần đầu được giữ; mã trống hoặc quá 64 byte thì bỏ, kệ không còn mã thì bỏ, tên trống đặt Kệ n, tên tối đa 60 ký tự, tối đa 20.000 mã | `packages/retail-kernel/src/ke-kiem.ts#cleanShelves` |
| R02 | Một chi nhánh một cấu hình; lưu thay cả danh sách, lưu rỗng là xoá cấu hình | `apps/api/src/ton-kho/ke-kiem.ts#keLuuAction` · `db/migrations/0259_kiot_ke_kiem.sql` |
| R03 | Cấu hình của chi nhánh khác chỉ để tham khảo: thấy chi nhánh nào đã có, mới lưu đứng trước, lấy về trình sửa thì cấu hình của mình chưa đổi cho tới khi bấm lưu | `apps/api/src/ton-kho/ke-kiem.ts#keNguonAction` · `apps/api/src/ton-kho/ke-kiem.ts#keLayAction` |
| R04 | Chỉ sửa được chi nhánh mình làm việc và phải có quyền sắp xếp kệ; cửa hàng khác không thấy | `apps/api/src/ton-kho/ke-kiem.ts#keLuuAction` · `apps/api/src/authz.ts#KIOT_PERMISSIONS` |
| R05 | Dựng nhanh: mỗi nhóm hàng một kệ, chưa có nhóm thì cuối; mã chưa xếp nằm khu riêng ở cuối, số thứ tự chạy liền qua mọi kệ; tách kệ, chuyển mã, đổi chỗ không làm mất hay nhân đôi mã | `apps/web/src/model/stock/shelf.ts` · `apps/web/src/view/stock/ShelfList.tsx` |
| R06 | Nhập tệp: ô Kệ trống lấy kệ dòng trên, mã trùng giữ lần đầu, mã chi nhánh chưa có hàng vẫn giữ và báo số lượng; tệp không đọc được, thiếu cột mã hoặc không có mã thì báo và không đổi gì | `apps/web/src/model/stock/shelf.ts#parseShelves` · `apps/web/src/model/stock/workbook.ts#readBook` |
| R07 | Chỉ nút Lưu mới đổi cấu hình; thay cả danh sách, xoá kệ, xoá cấu hình hay rời màn khi chưa lưu đều hỏi; máy chủ từ chối thì giữ bản đang sửa; chưa rõ kết quả thì chỉ gửi lại đúng danh sách đã gửi, không đè lên bản người khác lưu sau đó | `apps/web/src/controller/stock/useShelf.ts` · `apps/web/src/view/stock/ShelfTab.tsx` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: L4-XLS cho R06 đọc thêm tệp .xls nhị phân của Excel 97-2003.
- 2026-12-27: L4-MAN-KE thêm R05 tới R07 cùng màn React; R02, R03 có thêm bài kiểm trên màn.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/ke-kiem.test.ts` | giữ thứ tự kệ và mã; mã trùng giữ lần đầu, kể cả giữa hai kệ; kệ hết mã thì bỏ, tên trống đánh số theo kệ còn lại |
| R01 | negative | `packages/retail-kernel/test/ke-kiem.test.ts` | tên bỏ thẻ HTML, cắt 60 ký tự (đếm chữ, không đếm byte); mã bỏ ký tự điều khiển, giữ số 0 đầu, quá 64 byte thì bỏ |
| R01 | negative | `packages/retail-kernel/test/ke-kiem.test.ts` | tối đa 20.000 mã, phần sau bỏ |
| R01 | positive | `apps/api/test/ke-kiem.test.ts` | vài nghìn mã một lần lưu; người lưu được ghi lại |
| R02 | positive | `apps/api/test/ke-kiem.test.ts` | chưa cấu hình ⇒ rỗng; lưu ⇒ đọc lại đúng thứ tự kệ và mã, đã chuẩn hoá; lưu lần nữa thay cả danh sách |
| R02 | positive | `apps/api/test/ke-kiem.test.ts` | lưu rỗng ⇒ xoá cấu hình, cũng rời danh sách tham khảo; xoá lần nữa không lỗi |
| R03 | positive | `apps/api/test/ke-kiem.test.ts` | chi nhánh khác đã có cấu hình: không gồm mình, mới lưu đứng trước, có số mã và số kệ; lấy về xem thì cấu hình của mình chưa đổi |
| R04 | negative | `apps/api/test/ke-kiem.test.ts` | chỉ sửa được chi nhánh mình; thiếu quyền ⇒ 403; nhiều chi nhánh phải chọn; cửa hàng khác không thấy |
| R02 | positive | `apps/web/e2e/kho-ke.e2e.ts` | chưa cấu hình: bắt đầu từ nhóm hàng, mở kệ, đổi tên, đổi thứ tự, tách, chuyển, đưa lên đầu; lưu xong F5 vẫn đúng thứ tự |
| R03 | positive | `apps/web/e2e/kho-ke.e2e.ts` | chưa lưu mà rời màn thì hỏi; bỏ thay đổi về bản đã lưu; lấy mẫu chi nhánh khác; lưu hỏng thì giữ bản đang sửa; xoá cấu hình có hỏi |
| R05 | positive | `apps/web/e2e/kho-ke.e2e.ts` | chưa cấu hình: bắt đầu từ nhóm hàng, mở kệ, đổi tên, đổi thứ tự, tách, chuyển, đưa lên đầu; lưu xong F5 vẫn đúng thứ tự |
| R05 | positive | `apps/web/e2e/kho-ke.e2e.ts` | kéo thả: đổi chỗ kệ, chèn mã trước một mã, sang kệ khác, từ khu chưa xếp vào kệ; xoá kệ có hỏi, mã về khu chưa xếp; tìm thì tô dòng khớp |
| R06 | positive | `apps/web/e2e/kho-ke.e2e.ts` | Excel: tệp mẫu có đủ mã; nhập .xlsx, .xls và .csv, bỏ mã trùng, giữ mã chưa có hàng; tệp sai thì báo và không đổi gì |
| R06 | positive | `apps/web/test/shelf.test.ts` | tiêu đề nằm dưới vài dòng; ô Kệ trống lấy kệ dòng trên; mã trùng giữ lần đầu; mã lạ giữ lại kèm tên trong tệp |
| R06 | negative | `apps/web/test/shelf.test.ts` | không có cột Kệ thì vào một kệ; thiếu cột Mã hàng trong 20 dòng đầu, hoặc không có mã nào thì báo |
| R06 | positive | `apps/web/test/xls.test.ts` | tệp .xls thật: trang đầu, mã chữ giữ số 0 đầu, chữ Việt, số lẻ, số âm, ô và dòng trống đúng chỗ |
| R06 | negative | `apps/web/test/xls.test.ts` | Excel 95, có mật khẩu: nhắc lưu lại; tệp hỏng: báo không đọc được |
| R07 | negative | `apps/web/e2e/kho-ke.e2e.ts` | chưa lưu mà rời màn thì hỏi; bỏ thay đổi về bản đã lưu; lấy mẫu chi nhánh khác; lưu hỏng thì giữ bản đang sửa; xoá cấu hình có hỏi |

## Nguồn

- `packages/retail-kernel/src/ke-kiem.ts`
- `apps/api/src/ton-kho/ke-kiem.ts`
- `db/migrations/0259_kiot_ke_kiem.sql`
- `apps/api/src/authz.ts`
- `apps/web/src/model/stock/shelf.ts`
- `apps/web/src/model/stock/workbook.ts`
- `apps/web/src/model/stock/xls.ts`
- `apps/web/src/controller/stock/useShelf.ts`
- `apps/web/src/view/stock/ShelfTab.tsx`
- `apps/web/src/view/stock/ShelfList.tsx`
- Màn: `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/ShelfLayoutPage.tsx`, `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/thietLap.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-shelf-layout.php`

## Khác hệ cũ

- OpenPOS lưu theo site WordPress; Kiot lưu theo chi nhánh của cửa hàng.
- OpenPOS cho mọi người đăng nhập sửa; Kiot cần quyền `kiot:ke-kiem-sua`, thu ngân có sẵn.
- Tên kệ của Kiot bỏ cả ký tự điều khiển, vì cơ sở dữ liệu không lưu được.
- Màn kiểm hàng dùng cấu hình này chưa làm.
- Tệp Excel 95 trở về trước hoặc có mật khẩu: Kiot báo để lưu lại thành .xlsx.
- Bấm Lùi của trình duyệt khi chưa lưu thì Kiot chưa hỏi; bấm đường dẫn trong màn, tải lại và đóng trang thì hỏi.
