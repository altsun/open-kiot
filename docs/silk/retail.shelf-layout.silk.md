---
silk: bizcity_silk_thread@1
id: retail.shelf-layout
title: Sắp xếp kệ kiểm kho theo chi nhánh
intent: Mỗi chi nhánh có thứ tự kệ và thứ tự mã trong kệ của mình, để người kiểm kho đi đúng đường đi; chưa cấu hình thì danh sách như cũ.
keywords: [ke-kiem-kho, sap-xep-ke, thu-tu-kiem, shelf-layout, duong-di-kiem-kho]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 11aaa97df480feba008a996a93c67cd957995cba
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

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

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

## Nguồn

- `packages/retail-kernel/src/ke-kiem.ts`
- `apps/api/src/ton-kho/ke-kiem.ts`
- `db/migrations/0259_kiot_ke_kiem.sql`
- `apps/api/src/authz.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-shelf-layout.php`

## Khác hệ cũ

- OpenPOS lưu theo site WordPress; Kiot lưu theo chi nhánh của cửa hàng.
- OpenPOS cho mọi người đăng nhập sửa; Kiot cần quyền `kiot:ke-kiem-sua`, thu ngân có sẵn.
- Tên kệ của Kiot bỏ cả ký tự điều khiển, vì cơ sở dữ liệu không lưu được.
- Màn kiểm hàng dùng cấu hình này chưa làm.
