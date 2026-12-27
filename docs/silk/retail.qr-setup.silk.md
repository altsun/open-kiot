---
silk: bizcity_silk_thread@1
id: retail.qr-setup
title: Cửa hàng khai cấu hình nhận tiền QR và được duyệt
intent: Mỗi cửa hàng gửi ảnh mã QR đang dùng, ảnh phiếu bán, người liên hệ và tài khoản nhận; quản trị xem mọi cửa hàng, đồng ý hoặc yêu cầu gửi lại kèm lý do. Bản đã duyệt mà cửa hàng sửa thì phải duyệt lại.
keywords: [cấu hình QR, ảnh mã QR, ảnh bill, tài khoản ngân hàng, đấu nối VietQR, duyệt cấu hình, yêu cầu gửi lại, tổng hợp cửa hàng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 7123878774a5d72f0ccb396b782ffb7e56cbebc9
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-QR-CH); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Cửa hàng khai cấu hình nhận tiền QR và được duyệt

## Ý định

Mỗi cửa hàng gửi ảnh mã QR đang dùng, ảnh phiếu bán, người liên hệ và tài khoản nhận; quản trị xem mọi cửa hàng, đồng ý hoặc yêu cầu gửi lại kèm lý do. Bản đã duyệt mà cửa hàng sửa thì phải duyệt lại.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Gửi được khi có đủ ảnh mã QR, ảnh phiếu bán, họ tên, số điện thoại, chức vụ người điền và đã cam kết; ảnh đã gửi lần trước thì không phải chọn lại | `packages/retail-kernel/src/qr-config.ts#qrMissing` · `apps/api/src/qr/cau-hinh.ts#submitConfig` |
| R02 | Ảnh xét theo nội dung tệp: JPG, PNG, WEBP, GIF, tối đa 8MB; đổi đuôi tệp không qua được | `packages/retail-kernel/src/qr-config.ts#qrImageType` · `packages/retail-kernel/src/qr-config.ts#qrImageProblem` |
| R03 | Mỗi chi nhánh một cấu hình; gửi lại thì về chờ duyệt, dù bản trước đã được đồng ý | `apps/api/src/qr/cau-hinh.ts#submitConfig` |
| R04 | Đồng ý hoặc yêu cầu gửi lại chỉ áp cho đúng bản đang xem; yêu cầu gửi lại phải nói lý do; thiếu ảnh thì không đồng ý được | `apps/api/src/qr/cau-hinh.ts#reviewConfig` |
| R05 | Bảng tổng hợp có cả cửa hàng chưa gửi, và chỉ các chi nhánh người xem được giao | `packages/retail-kernel/src/qr-config.ts#qrGroups` · `apps/api/src/qr/actions.ts#qrConfigOverviewAction` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/qr-config.ts`
- `apps/api/src/qr/cau-hinh.ts`
- `apps/api/src/qr/actions.ts`
