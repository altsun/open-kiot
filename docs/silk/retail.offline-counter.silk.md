---
silk: bizcity_silk_thread@1
id: retail.offline-counter
title: Bán hàng khi máy bán mất mạng
intent: Quầy vẫn bán được khi không tới được máy chủ; đơn nằm bền trên máy, mỗi đơn một khoá, có mạng thì gửi bù theo thứ tự lập mà không mất đơn và không tạo đơn thứ hai.
keywords: [mất mạng, bán dự phòng, gửi bù, hàng đợi trên máy, dải số phiếu, offline sale, outbox, POS]
version: 0.1.2
language: vi
repo: hoanganh8389/open-kiot
commit: b486835a14fa330d40a8d3267c3444d86aab698c
updated: 2026-12-31
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.checkout-attempt, retail.document-number, retail.shift-cash]
---

<!-- [2026-12-28 10:30 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — phần thuần của máy bán, chưa nối vào màn; trạng thái để mức thấp nhất -->

<!-- [2026-12-28 11:16 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — đổi tên từ retail.offline-sale: tên đó là sợi phía máy chủ của Lane 2 -->

<!-- [2026-12-30 05:58 PM Johnny Chu - Chu Hoàng Anh] MM-4 — đọc lại và ghim 31d97f51c: thêm R20 -->
<!-- [2026-12-31 07:07 PM Johnny Chu - Chu Hoàng Anh] MM-4 — đọc lại và ghim b486835a1: sửa R20, mọi lỗi 4xx của riêng một đơn theo luật ba lần -->

# Silk — Bán hàng khi máy bán mất mạng

## Ý định

Quầy vẫn bán được khi không tới được máy chủ; đơn nằm bền trên máy, mỗi đơn một khoá, có mạng thì gửi bù theo thứ tự lập mà không mất đơn và không tạo đơn thứ hai.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Dự phòng chỉ bật khi cửa hàng mở công tắc: tự bật sau ba lỗi chưa rõ liên tiếp, hoặc bật tay. Tự bật thì tắt khi máy chủ trả lời và hết đơn chờ; bật tay chỉ tắt bằng tay; còn đơn chờ thì chưa tắt được | `apps/web/src/model/offline/mode.ts#noteFailure` · `apps/web/src/model/offline/mode.ts#noteSuccess` · `apps/web/src/model/offline/mode.ts#turnOff` |
| R02 | Đơn chỉ rời hàng đợi khi có biên nhận mang mã đơn; gửi theo thứ tự lập, đúng khoá và nội dung lúc bán; lỗi tạm thì dừng cả hàng đợi, giữ nguyên | `apps/web/src/model/offline/queue.ts#replay` |
| R03 | Hết phiên hoặc thiếu quyền thì dừng, giữ hàng đợi, không tính là một lần thử; gửi tiếp sau khi đăng nhập lại | `apps/web/src/model/offline/queue.ts#verdictOf` |
| R04 | Đơn máy chủ từ chối hẳn thì giữ lại kèm lý do và đi tiếp đơn sau; không tự gửi lại, chỉ gửi khi thu ngân bấm; vẫn tính vào số tiền chưa gửi khi chốt ca | `apps/web/src/model/offline/queue.ts#replay` · `apps/web/src/model/offline/queue.ts#leftOf` |
| R20 | Máy chủ có trả lời mà không nhận một đơn và không từ chối hẳn (mọi lỗi 4xx của riêng đơn đó, kể cả giờ lập ở tương lai, và 5xx): đủ ba lần thì gửi tiếp đơn sau; chỉ khi có đơn sau được nhận, và thử lại đơn đó vẫn lỗi, mới chuyển nó sang xử lý tay. Mọi đơn đều lỗi thì coi là máy chủ hỏng, không đánh dấu đơn nào. Không có trả lời, 408, 429, hết phiên thì dừng và không tính là một lần thử | `apps/web/src/model/offline/queue.ts#replay` |
| R05 | Hai cửa sổ thì một cửa sổ gửi; cùng một khoá không xếp hàng hai lần | `apps/web/src/model/offline/queue.ts#replay` · `apps/web/src/core-candidate/outbox-store.ts#openOutboxStore` |
| R06 | Mỗi dải số thuộc một quầy, một người, một ca, có hạn riêng; lấy số là bỏ khỏi dải ngay nên không in trùng; hết số hoặc hết hạn thì in mã tạm nhưng vẫn nêu dải; đổi người hoặc ca thì trả số chưa dùng | `apps/web/src/model/offline/code-pool.ts#codePool` |
| R07 | Lúc mất mạng không đổi hàng, ghi nợ, thu hộ ship, đổi điểm, voucher, QR | `apps/web/src/model/offline/allowed.ts#offlineBlock` |
| R08 | Tìm hàng trên máy ra cùng thứ tự với máy chủ: trùng mã, mã bắt đầu bằng, tên bắt đầu bằng, có chứa; hai mặt hàng cùng mã vạch thì để thu ngân chọn | `apps/web/src/model/offline/catalog.ts#searchLocal` |

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/web/test/offline.test.ts` | tự bật thì máy chủ trả lời và hết đơn chờ mới tắt; bật tay chỉ tắt bằng tay; còn đơn chờ thì chưa tắt được |
| R01 | negative | `apps/web/test/offline.test.ts` | ba lỗi liên tiếp mới tự bật; có một lần trả lời ở giữa thì đếm lại; cửa hàng không mở công tắc thì không bao giờ bật |
| R02 | positive | `apps/web/test/offline.test.ts` | gửi theo thứ tự lập, đúng khoá và nội dung cũ; máy chủ lỗi thì dừng, đơn còn nguyên, lần sau gửi tiếp cùng khoá |
| R02 | negative | `apps/web/test/offline.test.ts` | trả lời 200 mà không có mã đơn (trang chào wifi) thì đơn không rời hàng đợi |
| R03 | negative | `apps/web/test/offline.test.ts` | hết phiên thì dừng, giữ nguyên hàng đợi và không tính là một lần thử |
| R03 | positive | `apps/web/test/offline.test.ts` | làm theo details.queue của máy chủ; không có thì 401, 403 phải đăng nhập lại, 400 của Kiot là từ chối, còn lại là tạm thời |
| R04 | negative | `apps/web/test/offline.test.ts` | máy chủ từ chối hẳn một đơn: giữ đơn đó kèm lý do, gửi tiếp đơn sau; không tự gửi lại, chỉ gửi khi thu ngân bấm |
| R04 | positive | `apps/web/test/offline.test.ts` | đơn bị từ chối vẫn nằm trong số tiền chưa gửi khi chốt ca; ghi chú ca không quá 500 ký tự |
| R05 | negative | `apps/web/test/offline.test.ts` | cửa sổ khác đang gửi thì không gửi; cùng khoá không xếp hàng hai lần; đơn chờ duyệt được đếm kèm lý do |
| R06 | positive | `apps/web/test/offline.test.ts` | chưa có dải thì xin 50, còn từ 20 số thì thôi, còn 19 thì xin thêm cho đủ 50; mất trả lời thì gửi lại đúng khoá cũ |
| R06 | negative | `apps/web/test/offline.test.ts` | hai cửa sổ cùng lấy thì không ai trùng số; hết số hoặc dải hết hạn thì in mã tạm nhưng vẫn nêu dải; quầy khác, người khác không lấy được |
| R06 | detects | `apps/web/test/offline.test.ts` | đổi người hoặc đổi ca: số còn lại của dải cũ được rút ra trả, không ai lấy được nữa; mất trả lời rồi lại đổi người thì vẫn trả đủ |
| R07 | negative | `apps/web/test/offline.test.ts` | bán dự phòng chặn đổi hàng, ghi nợ, ship thu hộ, đổi điểm, voucher, QR; tiền mặt, thẻ, chuyển khoản thì bán được |
| R08 | positive | `apps/web/test/offline.test.ts` | trùng mã đứng đầu, rồi mã bắt đầu bằng, tên bắt đầu bằng, tên hoặc mã có chứa; gõ không dấu vẫn thấy |
| R08 | detects | `apps/web/test/offline.test.ts` | một ô mã vạch nhiều mã thì mã nào cũng quét được; hai mặt hàng cùng mã vạch thì trả cả hai để thu ngân chọn |
| R20 | positive | `apps/web/test/offline.test.ts` | một đơn luôn lỗi: hai lần đầu dừng, từ lần thứ ba thì gửi đơn sau; đơn sau đã nhận mới chuyển đơn lỗi sang xử lý tay |
| R20 | negative | `apps/web/test/offline.test.ts` | máy chủ hỏng: mọi đơn đều lỗi thì không đơn nào bị đánh dấu dù thử bao nhiêu lần; sống lại giữa lượt thì đơn lỗi được thử lại trước khi đánh dấu |
| R20 | limit | `apps/web/test/offline.test.ts` | không có trả lời, hết giờ, 429, hết phiên, máy chủ bảo thử lại sau: dừng, không tính là một lần thử, không bỏ qua đơn |

## Nguồn

- Hợp đồng máy bán và máy chủ BAN-MAT-MANG-v1 của Lane 2 (nhánh feat/lane2-ban-mat-mang, b9b04c8f, chưa ở main)
- `open-pos@104b3075:react/src/features/fallback/store.ts`
- `open-pos@104b3075:react/src/features/fallback/codePool.ts`
- `open-pos@104b3075:react/src/features/catalog/searchCatalog.ts`

## Lịch sử

- 2026-12-31: 0.1.2, R20 gồm mọi lỗi 4xx của riêng một đơn, kể cả giờ lập ở tương lai (MM-4).
- 2026-12-30: 0.1.1, thêm R20: một đơn luôn lỗi không chặn cả hàng đợi (MM-4).
- 2026-12-28: 0.1.0, lập từ L1-MAT-MANG-1.
