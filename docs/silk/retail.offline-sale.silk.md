---
silk: bizcity_silk_thread@1
id: retail.offline-sale
title: Đơn bán lập lúc mất mạng
intent: Quầy vẫn bán được khi mất mạng; đơn gửi bù được tính lại theo giá, thuế, khuyến mại lúc lập đơn chứ không theo lúc máy chủ nhận.
keywords: []
version: 0.2.0
language: vi
repo: hoanganh8389/open-kiot
commit: 552c9d7c132ef64e0e57ad96ffa35d4a21a4e1b8
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
---

<!-- sinh bằng silk.mjs new (việc P-OFF-MAY-CHU); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đơn bán lập lúc mất mạng

## Ý định

Quầy vẫn bán được khi mất mạng; đơn gửi bù được tính lại theo giá, thuế, khuyến mại lúc lập đơn chứ không theo lúc máy chủ nhận.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Giá và thuế của đơn gửi bù lấy theo giá trị có hiệu lực lúc lập đơn; đổi hoặc xoá về sau không ảnh hưởng | `apps/api/src/ban-mat-mang/lich-su.ts#pricesAt` |
| R02 | Chương trình khuyến mại tính theo đúng bản đang chạy lúc lập đơn, kể cả khi đã sửa hoặc lưu trữ | `apps/api/src/ban-mat-mang/lich-su.ts#programsAt` |
| R03 | Giờ lập đơn nằm trước mốc còn lưu của giá, thuế hoặc chương trình có sẵn thì báo là không biết chắc, không coi là khớp | `apps/api/src/ban-mat-mang/lich-su.ts#historyGaps` |
| R04 | Lịch sử giá, thuế, khuyến mại chỉ thêm, không sửa; mỗi lần đổi hoặc xoá đều có một dòng | `db/migrations/0286_kiot_lich_su_gia.sql` |
| R05 | Bán khi mất mạng mặc định tắt; tắt thì không cấp gói và dải số mới | `apps/api/src/ban-mat-mang/cong-tac.ts#assertOfflineOn` |
| R06 | Dải số lấy từ đúng bộ đếm của đơn có mạng, thuộc một quầy, một máy, một người lập, một ca; không số nào nằm ở hai dải | `apps/api/src/ban-mat-mang/dai-so.ts#offlineRangeAction` · `db/migrations/0287_kiot_dai_so.sql` |
| R07 | Chỉ nhận lại số của chính máy đó ở quầy đó, cùng năm, chưa có đơn dùng | `apps/api/src/ban-mat-mang/dai-so.ts#offlineRangeAction` |
| R08 | Dải sống 7 ngày, không sang năm sau vì số phiếu đếm theo năm | `apps/api/src/ban-mat-mang/dai-so.ts#expiryOf` |
| R09 | Giá, thuế, danh mục, chương trình hoặc cấu hình quầy đổi thì phiên bản gói đổi; bán hàng làm đổi tồn thì không | `apps/api/src/ban-mat-mang/goi.ts#offlineBundleAction` |
| R10 | Mã giảm giá và chương trình theo hạng, sinh nhật, lô, lượt, hồ sơ khách không áp lúc mất mạng | `apps/api/src/ban-mat-mang/chuong-trinh.ts#onlineOnly` |

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/mat-mang-lich-su.test.ts` | giá đổi rồi vẫn đọc lại được giá lúc lập đơn |
| R01 | limit | `apps/api/test/mat-mang-lich-su.test.ts` | giá riêng của cửa hàng đã xoá vẫn đúng ở giờ trước khi xoá |
| R01 | negative | `apps/api/test/mat-mang-lich-su.test.ts` | chưa khai giá và thuế ở giờ hỏi thì không có, không mượn giá về sau |
| R01 | positive | `apps/api/test/mat-mang-lich-su.test.ts` | thuế suất đổi sau khi lập đơn: đơn cũ giữ thuế cũ |
| R02 | positive | `apps/api/test/mat-mang-lich-su.test.ts` | chương trình sửa hoặc lưu trữ sau giờ lập đơn: tính theo bản lúc đó |
| R03 | limit | `apps/api/test/mat-mang-lich-su.test.ts` | nội dung có từ trước khi mở lịch sử: trước mốc còn lưu thì báo không biết chắc |
| R04 | negative | `apps/api/test/mat-mang-lich-su.test.ts` | lịch sử không sửa được, và cửa hàng khác không đọc được |
| R05 | negative | `apps/api/test/mat-mang-dai-so.test.ts` | mặc định tắt: máy bán thấy là tắt, không lấy được gói và dải số |
| R06 | positive | `apps/api/test/mat-mang-dai-so.test.ts` | dải số là số thật của quầy: hai dải và đơn có mạng không trùng nhau; gửi lại cùng khoá ra đúng dải cũ |
| R06 | limit | `apps/api/test/mat-mang-dai-so.test.ts` | hai yêu cầu cùng lúc không nhận chung số nào |
| R06 | negative | `apps/api/test/mat-mang-dai-so.test.ts` | người không được gán đứng quầy và người chi nhánh khác không lấy được dải số, gói |
| R06 | negative | `apps/api/test/mat-mang-dai-so.test.ts` | bắt buộc mở ca mà chưa mở thì không cấp; mở rồi thì dải ghi đúng ca |
| R07 | negative | `apps/api/test/mat-mang-dai-so.test.ts` | số trả lại được dùng tiếp; số đã có đơn, của máy khác, của quầy khác thì bỏ qua |
| R08 | limit | `apps/api/test/mat-mang-dai-so.test.ts` | hạn dải không vượt sang năm sau |
| R09 | positive | `apps/api/test/mat-mang-dai-so.test.ts` | phiên bản đổi khi giá đổi, không đổi khi bán hàng; đang tải dở mà giá đổi thì phải tải lại |
| R09 | limit | `apps/api/test/mat-mang-dai-so.test.ts` | gói đủ hàng, giá theo ĐVT, thuế, tồn, và chia trang cùng một phiên bản |
| R10 | negative | `apps/api/test/mat-mang-dai-so.test.ts` | chương trình thường áp được lúc mất mạng; mã giảm giá, sinh nhật, hạng, lô, hạn mức lượt thì không |

## Nguồn

- `apps/api/src/ban-mat-mang/lich-su.ts`
- `db/migrations/0286_kiot_lich_su_gia.sql`
- `apps/api/src/ban-mat-mang/cong-tac.ts`
- `apps/api/src/ban-mat-mang/dai-so.ts`
- `apps/api/src/ban-mat-mang/goi.ts`
- `apps/api/src/ban-mat-mang/chuong-trinh.ts`
- `db/migrations/0287_kiot_dai_so.sql`
