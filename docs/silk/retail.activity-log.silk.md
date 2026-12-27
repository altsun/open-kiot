---
silk: bizcity_silk_thread@1
id: retail.activity-log
title: Nhật ký hoạt động của chi nhánh
intent: Chủ và nhân viên cùng thấy phần mềm được dùng thế nào: ai làm gì lúc nào, mở suốt ca hay không, mà không phải ghi thêm bước nào và không biến thành cuộc đua số đơn.
keywords: [nhật ký hoạt động, giờ dùng phần mềm, phủ ca, mức tương tác, activity-log]
version: 0.2.1
language: vi
repo: hoanganh8389/open-kiot
commit: f87930bc49c3bfd95bdb885da84b7528186fbdfa
updated: 2026-12-28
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
| R01 | Mọi lệnh ghi của người dùng tự có trong nhật ký, kể cả lệnh hỏng; lệnh hỏng là một thao tác chứ không phải một đơn | `apps/api/src/nhat-ky/nap.ts#loadDay` |
| R02 | Việc chỉ xem (tìm hàng, tìm khách, mở lại đơn, in, xem và xuất báo cáo, xem tổng quan, xuất định mức tồn) do máy bán gộp rồi gửi theo lô; một mạch gõ là một lần tìm, hỏi lại liên tục là một lần; gửi hỏng thì bỏ, không ảnh hưởng việc bán | `apps/web/src/model/activity/tracker.ts#createTracker` · `apps/api/src/nhat-ky/actions.ts#activityTrackAction` |
| R03 | Thời lượng là ước lượng: nghỉ quá 30 phút là phiên mới, mỗi phiên ít nhất 5 phút; ngày và giờ theo Việt Nam | `packages/retail-kernel/src/activity.ts#sessionMinutes` |
| R04 | So giữa chi nhánh chỉ dùng giờ dùng và lượt thao tác, không đưa số đơn; mức tương tác theo vị trí trong nhóm đang hoạt động | `packages/retail-kernel/src/activity.ts#activityBand` · `packages/retail-kernel/src/activity.ts#activityBoard` |
| R05 | Mục tiêu hôm nay là số đơn hôm qua của chính chi nhánh | `packages/retail-kernel/src/activity.ts#dayGoal` |
| R06 | Nhật ký không hiện tên hay số điện thoại khách, cũng không giữ từ khoá đã gõ | `apps/api/src/nhat-ky/nap.ts#describe` |
| R07 | Thao tác không ghi chi nhánh hay loại máy thì lấy theo thao tác gần nhất của cùng người trong 12 giờ; vẫn không biết thì nói rõ còn bao nhiêu | `packages/retail-kernel/src/activity.ts#placeActivity` |
| R08 | Máy bị đưa về màn đăng nhập thì giữ lý do đầu tiên và việc đang làm, chỉ gửi sau khi đăng nhập lại được, đúng một lần; quá một ngày thì bỏ | `apps/web/src/model/activity/tracker.ts#createTracker` · `apps/web/src/model/session.ts#expelReason` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-28: 0.2.1, R02 thêm xem tổng quan và xuất định mức tồn (việc P5-QUET).
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).
- 2026-12-27: 0.2.0, thêm R08 (việc P5-DAYRA).

## Nguồn

- `apps/api/src/nhat-ky/nap.ts`
- `apps/api/src/nhat-ky/gop.ts`
- `apps/web/src/model/activity/tracker.ts`
- `apps/api/src/nhat-ky/actions.ts`
- `packages/retail-kernel/src/activity.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-activity-stats.php:35` (phiên 30 phút, đệm 5 phút), `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-activity-hook.php:24` (việc được ghi), `hoanganh8389/open-pos@104b3075:assets/js/pos-activity-beacon.js:1` (gửi theo lô), `hoanganh8389/open-pos@104b3075:include/class-tmdpos-init.php:679` (lý do bị đẩy ra)

## Khác hệ cũ

- OpenPOS ghi tệp nhật ký riêng, xoá được sau 90 ngày. Kiot đọc từ bằng chứng thao tác của lõi: không sửa, không xoá được, và không có bản ghi thứ hai để lệch.
- OpenPOS ghi cả từ khoá tìm, tên và số điện thoại khách. Kiot không đưa các thứ đó vào nhật ký vì bằng chứng không xoá được.
- OpenPOS so các shop trong mạng. Kiot so các chi nhánh trong cùng cửa hàng.
- Khoảng ngày dài quá 31 ngày: OpenPOS giữ 31 ngày đầu, Kiot giữ 31 ngày gần nhất.
- OpenPOS mở một cổng không cần đăng nhập để ghi lý do bị đẩy ra vào tệp. Kiot giữ ở máy rồi ghi sau khi đăng nhập lại, nên dòng đó mang tên người đăng nhập lại; không ai đăng nhập lại trên máy đó trong một ngày thì mất dòng.
- Chưa có: ghi việc sửa phiếu trả, vì Kiot chưa có việc đó.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/nhat-ky.test.ts` | đơn bán, phiếu trả, đơn hỏng: có sẵn trong nhật ký, đúng số phiếu và quầy; đơn hỏng là một thao tác chứ không phải một đơn |
| R01 | positive | `apps/api/test/nhat-ky-viec.test.ts` | lập và sửa phiếu chuyển kho: về đúng chi nhánh của kho xuất, kèm số dòng hàng |
| R02 | positive | `apps/web/test/activity.test.ts` | một mạch gõ là một lần tìm; gửi một lô lúc rảnh, kèm quầy và số giây đã qua |
| R02 | negative | `apps/web/test/activity.test.ts` | lệnh ghi và lời gọi hỏng không ghi thêm; gửi nhật ký hỏng thì việc của quầy vẫn chạy |
| R02 | positive | `apps/web/e2e/thiet-lap-nhat-ky.e2e.ts` | thu ngân bán, in, mở lại đơn, tìm khách: nhật ký của chi nhánh có đủ, đúng số đơn, đúng người, lọc được |
| R02 | positive | `apps/api/test/nhat-ky-viec.test.ts` | xem tổng quan và xuất định mức tồn: mỗi việc một loại riêng trong nhật ký |
| R03 | limit | `packages/retail-kernel/test/activity.test.ts` | phiên: nghỉ đúng 30 phút vẫn cùng phiên, quá 30 phút là phiên mới; phiên một thao tác tính 5 phút |
| R04 | positive | `packages/retail-kernel/test/activity.test.ts` | mức tương tác theo vị trí giờ dùng trong nhóm đang hoạt động; chưa có thao tác thì chưa dùng |
| R04 | negative | `apps/api/test/nhat-ky.test.ts` | nhiều chi nhánh: mỗi chi nhánh số riêng, bảng chung có cả hai và đánh dấu chi nhánh mình; cửa hàng khác không thấy |
| R05 | positive | `packages/retail-kernel/test/activity.test.ts` | mục tiêu hôm nay bằng số đơn hôm qua |
| R06 | negative | `apps/api/test/nhat-ky-viec.test.ts` | lưu khách: có dòng, không lộ tên và số điện thoại khách |
| R07 | positive | `packages/retail-kernel/test/activity.test.ts` | thao tác thiếu chi nhánh hoặc loại máy lấy theo thao tác gần nhất của cùng người trong 12 giờ |
| R08 | positive | `apps/web/e2e/phien.e2e.ts` | phiên bị đóng giữa ca: về màn đăng nhập; đăng nhập lại thì nhật ký có lý do và việc đang làm |
| R08 | limit | `apps/web/test/activity.test.ts` | bị đẩy ra: giữ lý do đầu tiên, không gửi khi chưa đăng nhập lại; tải lại trang rồi đăng nhập thì gửi đúng một lần, đúng giờ và đúng quầy; quá một ngày thì bỏ |
| R08 | negative | `apps/api/test/nhat-ky-viec.test.ts` | máy bị đưa về màn đăng nhập: nhật ký nói lý do và việc đang làm; mã lạ hiện nguyên mã, chữ không đúng dạng thì bỏ |
