---
silk: bizcity_silk_thread@1
id: retail.bank-transfer-match
title: Khớp giao dịch ngân hàng với phiếu bán
intent: Khách quét mã VietQR có sẵn số tiền và mã phiếu; máy đọc giao dịch của tài khoản nhận, thấy đúng mã đúng tiền thì tự chốt đơn, sai tiền thì nhắc thu ngân.
keywords: [VietQR, EMVCo, nội dung chuyển khoản, đối chiếu ngân hàng, tiền về, sai số tiền, giao dịch thanh toán, cổng ngân hàng]
version: 0.2.0
language: vi
repo: hoanganh8389/open-kiot
commit: 08a290d6728d1af44a8b81394142c5a6df36b242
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
| R06 | Mỗi tài khoản hỏi ngân hàng một lần một lúc, có kết quả tìm tiền thì các quầy dùng chung 3 giây; danh sách đã xem rồi thì bấm lại là hỏi mới; một trang quá 8 giây hoặc cả lượt quá 15 giây thì thôi, báo lỗi không lộ chi tiết | `apps/api/src/qr/cong.ts#findTransfer` · `apps/api/src/qr/cong.ts#listTxns` |
| R07 | Ngân hàng chậm không giữ giao dịch CSDL: yêu cầu chờ tối đa 1 giây (danh sách 3 giây) rồi trả lời đang hỏi; lời gọi chạy tiếp ở nền, lần hỏi sau đọc kết quả | `apps/api/src/qr/cong.ts#findTransfer` · `apps/api/src/qr/actions-tien.ts#saleQrStatusAction` |

## Khác biệt đã biết

<!-- [2026-12-27 11:09 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD -->
- Chưa nối ngân hàng thật nào: test và E2E dùng cổng giả lập. Gắn cổng thật qua `registerBankGateway`.
- POS dựng ảnh mã ở máy chủ của cổng; Kiot vẽ mã ngay trên máy quầy từ chuỗi EMVCo.
- POS chỉ nhận mã liền một khối; Kiot nhận cả khi ngân hàng giữ hoặc đổi dấu gạch của mã phiếu.

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-28: 0.2.0, đổi R06, thêm R07 (L2-QR-CHO). OpenPOS không có luật này: ở đó mỗi lần hỏi là một yêu cầu PHP riêng, không giữ giao dịch CSDL.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/vietqr.test.ts` | đúng tài khoản, số tiền, nội dung và mã kiểm; phần lẻ .00 vẫn là đồng chẵn |
| R01 | negative | `packages/retail-kernel/test/vietqr.test.ts` | số tiền có xu, bằng 0, tài khoản sai thì không dựng mã |
| R02 | positive | `packages/retail-kernel/test/vietqr.test.ts` | mã phải đứng riêng, đúng số tiền; sai tiền thì báo; đúng cả hai luôn thắng dù đứng sau |
| R02 | negative | `packages/retail-kernel/test/vietqr.test.ts` | khoản ghi nợ, giao dịch lỗi, số tiền không đọc được thì bỏ qua |
| R03 | positive | `apps/api/test/qr-giao-dich.test.ts` | ngân hàng báo có đúng mã đúng tiền: máy tự chốt đơn một lần, ghi mã giao dịch; gọi lại không thu thêm |
| R04 | positive | `apps/api/test/qr-giao-dich.test.ts` | hai máy cùng hỏi: một lần gọi ngân hàng, một khoản thu; đơn đã huỷ thì không nhận |
| R04 | negative | `apps/api/test/qr-giao-dich.test.ts` | phần còn nợ của đơn: có mã đúng số còn nợ, nhưng không tự nhận tiền |
| R05 | negative | `apps/api/test/qr-giao-dich.test.ts` | chưa gửi, chưa duyệt, thiếu tài khoản thì chưa có mã và nói rõ phải làm gì; duyệt rồi thì có |
| R06 | positive | `apps/api/test/qr-giao-dich.test.ts` | tìm tiền qua nhiều trang; kết quả dùng chung 3 giây rồi hỏi lại; ngân hàng treo thì thôi chờ |
| R06 | negative | `apps/api/test/qr-giao-dich.test.ts` | chưa nối cổng, khoảng ngày sai, cửa hàng chưa duyệt tài khoản, ngân hàng hỏng: báo rõ, không lộ lỗi trong |
| R07 | positive | `apps/api/test/qr-giao-dich.test.ts` | ngân hàng chậm: trả lời đang hỏi sau một giây, giao dịch CSDL đã đóng, chưa thu; có kết quả thì lần hỏi sau tự chốt, vẫn một lần gọi |
| R07 | negative | `apps/api/test/qr-giao-dich.test.ts` | tìm tiền qua nhiều trang; kết quả dùng chung 3 giây rồi hỏi lại; ngân hàng treo thì thôi chờ |
| R07 | positive | `apps/api/test/qr-giao-dich.test.ts` | máy chủ khởi động lại giữa lúc đang hỏi: đơn vẫn chờ, chưa thu; hỏi lại từ đầu thì chốt được |

## Nguồn

- `packages/retail-kernel/src/vietqr.ts`
- `apps/api/src/qr/actions-tien.ts`
- `apps/api/src/qr/cong.ts`
