---
silk: bizcity_silk_thread@1
id: retail.awaiting-transfer
title: Đơn chờ tiền chuyển khoản và huỷ đơn chờ
intent: Bán bằng QR khi tiền chưa về: đơn giữ hàng nhưng chưa ghi thu phần QR; tiền về thì hoàn tất, khách không trả thì huỷ và hàng về kho. Đơn đã thu xong không huỷ, phải lập phiếu trả.
keywords: [QR, chuyển khoản, chờ tiền, awaiting payment, huỷ đơn, cancel order, báo có]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 862856e3506572449cbef3d8d5008e764789fd94
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-HUY); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đơn chờ tiền chuyển khoản và huỷ đơn chờ

## Ý định

Bán bằng QR khi tiền chưa về: đơn giữ hàng nhưng chưa ghi thu phần QR; tiền về thì hoàn tất, khách không trả thì huỷ và hàng về kho. Đơn đã thu xong không huỷ, phải lập phiếu trả.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đơn có phần QR chưa thấy tiền là đơn chờ: hàng đã trừ kho, phần QR không phải tiền đã thu và không có dòng thu; đã thu + nợ + QR chờ = tổng đơn | `packages/retail-kernel/src/awaiting.ts#splitWaiting` · `db/migrations/0212_kiot_don_cho_tien.sql` |
| R02 | Tiền về phải đúng số phần QR; dòng thu dùng mã khoản thu đã cấp lúc bán; báo lần hai không ghi thêm và giữ nguồn báo đầu tiên | `packages/retail-kernel/src/awaiting.ts#refuseReceived` · `apps/api/src/actions/cho-tien.ts#qrConfirmAction` |
| R03 | Thu ngân xác nhận tay và gia hạn mã chỉ trong ngày bán; ngân hàng báo có thì ngày nào cũng nhận vì khách đã trả | `packages/retail-kernel/src/awaiting.ts#refuseReceived` · `packages/retail-kernel/src/awaiting.ts#refuseRenew` |
| R04 | Chỉ huỷ được đơn đang chờ; đơn đã thu xong, kể cả đã trả một phần, phải lập phiếu trả (409 CANCEL_COMPLETED); đơn đã huỷ không nhận tiền nữa | `packages/retail-kernel/src/awaiting.ts#refuseCancel` |
| R05 | Huỷ đơn chờ đưa đúng số hàng về đúng kho đã xuất, một lần; phần đã thu bằng hình thức khác phải trả lại khách; huỷ và nhận tiền cùng lúc thì chỉ một việc được làm | `apps/api/src/ban-hang/ghi.ts#putBackSale` · `apps/api/src/actions/cho-tien.ts#saleCancelAction` |
| R06 | Huỷ đơn cần quyền quản lý; ngân hàng báo có chỉ nhận từ khoá máy của cổng thanh toán | `apps/api/src/actions/cho-tien.ts#qrReceivedAction` · `apps/api/src/authz.ts#KIOT_PERMISSIONS` |
| R07 | Đổi hàng không để đơn chờ: huỷ đơn sẽ bỏ mất tiền hàng trả đã đối trừ | `apps/api/src/ban-hang/lap-don.ts#confirmSale` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/awaiting.ts`
- `db/migrations/0212_kiot_don_cho_tien.sql`
- `apps/api/src/actions/cho-tien.ts`
- `apps/api/src/ban-hang/ghi.ts`
- `apps/api/src/authz.ts`
- `apps/api/src/ban-hang/lap-don.ts`
