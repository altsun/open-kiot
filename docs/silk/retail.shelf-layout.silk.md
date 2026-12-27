---
silk: bizcity_silk_thread@1
id: retail.shelf-layout
title: Sắp xếp kệ kiểm kho theo chi nhánh
intent: Mỗi chi nhánh có thứ tự kệ và thứ tự mã trong kệ của mình, để người kiểm kho đi đúng đường đi; chưa cấu hình thì danh sách như cũ.
keywords: [ke-kiem-kho, sap-xep-ke, thu-tu-kiem, shelf-layout, duong-di-kiem-kho]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 29a1918bcef32d7f3f988c61c149503d1d22163e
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

## Nguồn

- `packages/retail-kernel/src/ke-kiem.ts`
- `apps/api/src/ton-kho/ke-kiem.ts`
- `db/migrations/0259_kiot_ke_kiem.sql`
- `apps/api/src/authz.ts`
