---
silk: bizcity_silk_thread@1
id: retail.activity-log
title: Nhật ký hoạt động của chi nhánh
intent: Chủ và nhân viên cùng thấy phần mềm được dùng thế nào: ai làm gì lúc nào, mở suốt ca hay không, mà không phải ghi thêm bước nào và không biến thành cuộc đua số đơn.
keywords: [nhật ký hoạt động, giờ dùng phần mềm, phủ ca, mức tương tác, activity-log]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 5bf400189761965791e8a6060acca4215390c14d
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.shift-cash]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-NK); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Nhật ký hoạt động của chi nhánh

## Ý định

Chủ và nhân viên cùng thấy phần mềm được dùng thế nào: ai làm gì lúc nào, mở suốt ca hay không, mà không phải ghi thêm bước nào và không biến thành cuộc đua số đơn.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mọi lệnh ghi của người dùng tự có trong nhật ký, kể cả lệnh hỏng; lệnh hỏng là một thao tác chứ không phải một đơn | `apps/api/src/nhat-ky/nap.ts#loadActivity` |
| R02 | Việc chỉ xem (tìm hàng, tìm khách, mở lại đơn, in, xem và xuất báo cáo) do máy bán gộp rồi gửi theo lô; một mạch gõ là một lần tìm, hỏi lại liên tục là một lần; gửi hỏng thì bỏ, không ảnh hưởng việc bán | `apps/web/src/model/activity/tracker.ts#createTracker` · `apps/api/src/nhat-ky/actions.ts#activityTrackAction` |
| R03 | Thời lượng là ước lượng: nghỉ quá 30 phút là phiên mới, mỗi phiên ít nhất 5 phút; ngày và giờ theo Việt Nam | `packages/retail-kernel/src/activity.ts#sessionMinutes` |
| R04 | So giữa chi nhánh chỉ dùng giờ dùng và lượt thao tác, không đưa số đơn; mức tương tác theo vị trí trong nhóm đang hoạt động | `packages/retail-kernel/src/activity.ts#activityBand` · `packages/retail-kernel/src/activity.ts#activityBoard` |
| R05 | Mục tiêu hôm nay là số đơn hôm qua của chính chi nhánh | `packages/retail-kernel/src/activity.ts#dayGoal` |
| R06 | Nhật ký không hiện tên hay số điện thoại khách, cũng không giữ từ khoá đã gõ | `apps/api/src/nhat-ky/nap.ts#describe` |
| R07 | Thao tác không ghi chi nhánh hay loại máy thì lấy theo thao tác gần nhất của cùng người trong 12 giờ; vẫn không biết thì nói rõ còn bao nhiêu | `packages/retail-kernel/src/activity.ts#placeActivity` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/nhat-ky/nap.ts`
- `apps/web/src/model/activity/tracker.ts`
- `apps/api/src/nhat-ky/actions.ts`
- `packages/retail-kernel/src/activity.ts`
