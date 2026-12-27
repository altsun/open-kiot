---
silk: bizcity_silk_thread@1
id: retail.checkout-attempt
title: Một ý định trả tiền ở màn bán
intent: Mỗi lần thu ngân xác nhận trả tiền là một ý định có một khoá và một nội dung; màn bán giữ nguyên cả hai qua mất mạng, hết giờ, tải lại trang cho tới khi máy chủ trả lời dứt khoát, để không bán trùng và không mất đơn.
keywords: [ý định trả tiền, chống bấm đôi, gửi lại cùng khoá, chưa rõ đơn đã tạo hay chưa, khoá giỏ, checkout attempt, idempotency key, POS]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: a637d5894924c3cdb85f62e88ff32a8c0ff7e779
updated: 2026-12-27
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.store-cutover]
---

<!-- sinh bằng silk.mjs new (việc P3-2); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Một ý định trả tiền ở màn bán

## Ý định

Mỗi lần thu ngân xác nhận trả tiền là một ý định có một khoá và một nội dung; màn bán giữ nguyên cả hai qua mất mạng, hết giờ, tải lại trang cho tới khi máy chủ trả lời dứt khoát, để không bán trùng và không mất đơn.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Một lần xác nhận chốt một khoá và nguyên nội dung đơn; bấm đôi không sinh ý định thứ hai; mọi lần gửi lại (tự động, bấm tay, sau khi làm mới vé) dùng đúng khoá và nội dung đó; ý định sau là khoá mới | `apps/web/src/model/sale/attempt.ts#newAttempt` · `apps/web/src/controller/sale/useCheckout.ts#useCheckout` · `apps/web/src/model/http.ts#httpCall` |
| R02 | Ý định nằm trong kho bền của máy bán trước khi yêu cầu rời máy; mở lại màn thì còn nguyên và chờ thu ngân bấm Gửi lại; hạn dọn giỏ không được xoá ý định chưa rõ kết quả | `apps/web/src/controller/sale/useCheckout.ts#useCheckout` · `apps/web/src/model/sale/cart.ts#reviveCart` |
| R03 | Ý định chỉ kết thúc khi có biên nhận hoặc khi máy chủ chắc chắn không tạo đơn; lỗi mạng, 5xx, và ở lần gửi lại cả lỗi trả trước lớp chống trùng (vé, quyền, khuôn đầu vào) đều là chưa rõ, phải giữ khoá | `apps/web/src/model/sale/attempt.ts#classify` |
| R04 | Hoá đơn đang chờ xác nhận bị khoá: không thêm, sửa, đổi hình thức, đóng; thu ngân mở hoá đơn khác để bán tiếp | `apps/web/src/model/sale/cart.ts#isLocked` |
| R05 | Quá hạn máy chủ giữ khoá thì cùng khoá sẽ tạo đơn mới, nên màn bán không gửi lại nữa mà buộc tra đơn trước khi bỏ chờ | `apps/web/src/model/sale/attempt.ts#isExpired` |

## Nguồn

- `apps/web/src/model/sale/attempt.ts`
- `apps/web/src/controller/sale/useCheckout.ts`
- `apps/web/src/model/http.ts`
- `apps/web/src/model/sale/cart.ts`
