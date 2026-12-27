---
silk: bizcity_silk_thread@1
id: retail.qr-setup
title: Cửa hàng khai cấu hình nhận tiền QR và được duyệt
intent: Mỗi cửa hàng gửi ảnh mã QR đang dùng, ảnh phiếu bán, người liên hệ và tài khoản nhận; quản trị xem mọi cửa hàng, đồng ý hoặc yêu cầu gửi lại kèm lý do. Bản đã duyệt mà cửa hàng sửa thì phải duyệt lại.
keywords: [cấu hình QR, ảnh mã QR, ảnh bill, tài khoản ngân hàng, đấu nối VietQR, duyệt cấu hình, yêu cầu gửi lại, tổng hợp cửa hàng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 6dc28c344d1341ca16e9ccb2ce40a3243521cdb3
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

## Khác biệt đã biết

<!-- [2026-12-27 09:19 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH -->
- POS lưu ở từng website rồi quét lại để dựng bảng tổng hợp; Kiot một CSDL nên bảng tổng hợp đọc thẳng, không có nút quét lại.
- POS giữ ảnh ở thư viện công khai; Kiot giữ trong kho tệp của lõi, chỉ người của chi nhánh đó xem được.
- Cấu hình đã duyệt chưa tự bật QR động ở quầy: chờ phần cổng thanh toán.

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/cau-hinh-qr.test.ts` | gửi đủ rồi bổ sung: ảnh cũ giữ nguyên nếu không chọn lại, ảnh mới thay đúng ảnh đó; mỗi lần gửi lại quay về chờ duyệt |
| R01 | negative | `apps/api/test/cau-hinh-qr.test.ts` | cửa hàng mới: nêu đủ thứ còn thiếu; gửi thiếu, chưa cam kết, sai ảnh, ngân hàng lạ thì không lưu gì |
| R02 | positive | `packages/retail-kernel/test/qr-config.test.ts` | loại ảnh theo nội dung: JPG, PNG, WEBP, GIF; tệp khác đổi đuôi, ảnh HEIC của iPhone, tệp cụt đều không nhận |
| R02 | negative | `packages/retail-kernel/test/qr-config.test.ts` | ảnh quá 8MB, tệp rỗng, sai loại có câu báo riêng nêu đúng ảnh; đúng 8MB thì nhận |
| R04 | negative | `apps/api/test/cau-hinh-qr.test.ts` | duyệt: yêu cầu gửi lại phải có ghi chú; bản đang xem đã cũ thì phải tải lại; thu ngân không duyệt được |
| R05 | positive | `apps/api/test/cau-hinh-qr.test.ts` | tổng hợp: có cả cửa hàng chưa gửi, nhóm theo tình trạng; dữ liệu cũ thiếu ảnh thì không đồng ý được |
| R05 | negative | `apps/api/test/cau-hinh-qr.test.ts` | phạm vi: chi nhánh khác, đơn vị khác không xem, không gửi, không duyệt, không tải ảnh được |
| R03 | positive | `apps/api/test/cau-hinh-qr.test.ts` | sáu máy cùng gửi lần đầu: một cấu hình, đủ sáu lần gửi, ảnh đang dùng là của bản sau |

## Nguồn

- `packages/retail-kernel/src/qr-config.ts`
- `apps/api/src/qr/cau-hinh.ts`
- `apps/api/src/qr/actions.ts`
