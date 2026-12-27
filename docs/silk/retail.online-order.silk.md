---
silk: bizcity_silk_thread@1
id: retail.online-order
title: Đơn online từ bot tới hoá đơn
intent: Khách chốt đơn qua bot hoặc điện thoại; cửa hàng xác nhận, giao, thu tiền; việc của khách không mất, không làm hai lần, và ai hay bom hàng thì cửa hàng nào cũng biết.
keywords: [đơn online, bot bán hàng, khách bom hàng, chia đơn, yêu cầu sửa huỷ, khiếu nại, báo chuyển khoản, hẹn lại, gửi lại không trùng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 31db90ac4f98acc32dc1a3a903e660ac35743328
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-ONLINE); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đơn online từ bot tới hoá đơn

## Ý định

Khách chốt đơn qua bot hoặc điện thoại; cửa hàng xác nhận, giao, thu tiền; việc của khách không mất, không làm hai lần, và ai hay bom hàng thì cửa hàng nào cũng biết.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đơn online đi một chiều Mới, Đã xác nhận, Đang giao, Hoàn tất; chỉ thành Hoàn tất khi đã lập hoá đơn, trong cùng giao dịch với hoá đơn; hai máy cùng thu thì một máy được | `packages/retail-kernel/src/online.ts#onlineMayGo` · `apps/api/src/don-online/noi-don.ts#claimOnline` · `apps/api/src/don-online/noi-don.ts#finishOnline` |
| R02 | Khách huỷ trước khi giao không tính bom; hàng đã đi mà khách không nhận là bom, đếm theo số điện thoại ở mọi cửa hàng | `packages/retail-kernel/src/online.ts#onlineCancelKinds` · `packages/retail-kernel/src/online.ts#onlineAcceptedCancel` · `apps/api/src/don-online/ghi.ts#cancelOnline` |
| R03 | Hàng đang giao thì khách chỉ xin sửa hoặc huỷ; cửa hàng duyệt mới đổi đơn, mỗi yêu cầu duyệt một lần | `apps/api/src/don-online/ghi.ts#updateOnline` · `apps/api/src/don-online/ghi.ts#resolveRequest` |
| R04 | Bot gửi lại cùng mã đơn thì không có đơn thứ hai, cùng mã sự kiện thì không làm lại; mã sự kiện của đơn khác thì từ chối | `apps/api/src/don-online/ghi.ts#createOnline` · `apps/api/src/don-online/ghi.ts#updateOnline` |
| R05 | Đơn chờ chia chưa thuộc cửa hàng nào: không xác nhận, không thu tiền được; người điều phối chia hoặc bật tự chia | `apps/api/src/don-online/noi-don.ts#assignOnline` · `apps/api/src/don-online/noi-don.ts#placeOf` |
| R06 | Huỷ hoá đơn còn chờ chuyển khoản thì đơn online trở về đúng bước trước khi thu, thu lại được | `apps/api/src/don-online/noi-don.ts#reopenOnline` |
| R07 | Khách báo đã chuyển khoản chỉ để đối chiếu, không ghi là đã thu; tệp nhận theo nội dung, chỉ đọc được qua đúng đơn của nó | `apps/api/src/don-online/ghi.ts#paymentOnline` · `apps/api/src/don-online/tep.ts#readFile` |
| R08 | Khiếu nại chỉ nhận khi hàng đã đi; đóng phải ghi kết quả | `apps/api/src/don-online/tep.ts#complain` · `apps/api/src/don-online/tep.ts#handleComplaint` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/online.ts`
- `apps/api/src/don-online/noi-don.ts`
- `apps/api/src/don-online/ghi.ts`
- `apps/api/src/don-online/tep.ts`
