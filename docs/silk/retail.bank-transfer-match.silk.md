---
silk: bizcity_silk_thread@1
id: retail.bank-transfer-match
title: Khớp giao dịch ngân hàng với phiếu bán
intent: Khách quét mã VietQR có sẵn số tiền và mã phiếu; máy đọc giao dịch của tài khoản nhận, thấy đúng mã đúng tiền thì tự chốt đơn, sai tiền thì nhắc thu ngân.
keywords: [VietQR, EMVCo, nội dung chuyển khoản, đối chiếu ngân hàng, tiền về, sai số tiền, giao dịch thanh toán, cổng ngân hàng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 3cea46e7c7ea1b16ff73702d25a6c74c70a27045
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-QR-GD); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Khớp giao dịch ngân hàng với phiếu bán

## Ý định

Khách quét mã VietQR có sẵn số tiền và mã phiếu; máy đọc giao dịch của tài khoản nhận, thấy đúng mã đúng tiền thì tự chốt đơn, sai tiền thì nhắc thu ngân.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Nội dung chuyển khoản mang mã phiếu chỉ gồm chữ và số, đứng trước mã cửa hàng; mã VietQR mang đúng số tiền còn phải chuyển, là đồng chẵn | `packages/retail-kernel/src/vietqr.ts#transferContent` · `packages/retail-kernel/src/vietqr.ts#vietQr` |
| R02 | Một khoản ngân hàng chỉ khớp khi là khoản ghi có thành công, mã phiếu đứng riêng trong nội dung và đúng số tiền | `packages/retail-kernel/src/vietqr.ts#matchTransfer` · `packages/retail-kernel/src/vietqr.ts#hasToken` |
| R03 | Đúng mã mà sai số tiền thì báo thu ngân, không ghi đã thu; có thêm khoản đúng cả hai thì khoản đó thắng | `packages/retail-kernel/src/vietqr.ts#matchTransfer` · `apps/api/src/qr/actions-tien.ts#saleQrCheckAction` |
| R04 | Chỉ đơn đang chờ chuyển khoản mới tự nhận tiền; gọi lại hay hai máy cùng hỏi vẫn một khoản thu; phần còn nợ thu ở màn Thu nợ | `apps/api/src/qr/actions-tien.ts#saleQrCheckAction` |
| R05 | Chỉ tài khoản đã được duyệt mới tạo mã; thiếu thì nêu việc phải làm | `apps/api/src/qr/actions-tien.ts#saleQrCodeAction` |
| R06 | Mỗi tài khoản hỏi ngân hàng nhiều nhất một lần trong 3 giây, các quầy dùng chung kết quả; ngân hàng không trả lời thì thôi chờ, báo lỗi không lộ chi tiết | `apps/api/src/qr/cong.ts#findTransfer` · `apps/api/src/qr/cong.ts#listTxns` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/vietqr.ts`
- `apps/api/src/qr/actions-tien.ts`
- `apps/api/src/qr/cong.ts`
