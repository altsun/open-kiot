---
silk: bizcity_silk_thread@1
id: retail.sale-window
title: Khung giờ được ra đơn bán
intent: Ngoài giờ mở cửa thì quầy không ra được đơn, nên không có đơn lập khống lúc đêm; việc trả hàng, thu nợ và tiền khách đã chuyển vẫn xử lý được.
keywords: [khung giờ bán, giờ mở cửa, ngoài giờ, chặn bán, sale-window]
version: 0.2.0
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
related: [retail.sale-return]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-KG); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Khung giờ được ra đơn bán

## Ý định

Ngoài giờ mở cửa thì quầy không ra được đơn, nên không có đơn lập khống lúc đêm; việc trả hàng, thu nợ và tiền khách đã chuyển vẫn xử lý được.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Giờ mở tính vào khung, giờ đóng không tính; đóng nhỏ hơn mở là qua đêm; hai giờ bằng nhau là bán cả ngày | `packages/retail-kernel/src/sale-window.ts#inSaleWindow` |
| R02 | Chi nhánh chưa đặt thì bán từ 06:30 tới 22:15, tính theo giờ Việt Nam | `packages/retail-kernel/src/sale-window.ts#DEFAULT_SALE_WINDOW` · `apps/api/src/khung-gio/luat.ts#vnTime` |
| R03 | Ngoài khung giờ thì không ra đơn bán và không ra đơn mới của đổi hàng; không ghi gì vào sổ, câu báo nêu khung giờ, giỏ còn nguyên | `apps/api/src/khung-gio/luat.ts#assertSaleWindow` |
| R04 | Không chặn trả hàng, thu nợ và xác nhận tiền chuyển khoản đã về | `apps/api/src/khung-gio/luat.ts#assertSaleWindow` |
| R05 | Gửi lại đúng khoá của đơn đã ghi trước giờ đóng thì trả lại đơn cũ, không báo ngoài giờ | `apps/api/src/khung-gio/luat.ts#assertSaleWindow` |
| R06 | Mỗi chi nhánh một khung; chỉ người có quyền sửa cấu hình mới đổi được; để trống cả hai giờ là về mặc định | `apps/api/src/khung-gio/actions.ts` |
| R07 | Lối bán cả ngày cho máy chạy thử không có tác dụng ở bản chạy thật | `apps/api/src/khung-gio/luat.ts#windowOf` |
| R08 | Mỗi lần chặn phát một sự kiện nêu chi nhánh, quầy, giờ và khung giờ, đi bằng giao dịch riêng nên không mất khi đơn lùi; người quản cấu hình được báo chuông, mỗi chi nhánh một lần trong một giờ | `apps/api/src/khung-gio/bao-chan.ts#announceBlocked` · `apps/api/src/khung-gio/luat.ts#assertSaleWindow` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-28: 0.2.0, thêm R08 — hồi cứu (retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586:includes/class-tgs-pos-sale-guard.php:139-155; không tính là bằng chứng native (UIU-05b). Ghim lại `21a70251f`.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/sale-window.ts`
- `apps/api/src/khung-gio/luat.ts`
- `apps/api/src/khung-gio/actions.ts`
- `apps/api/src/khung-gio/bao-chan.ts`
- `db/migrations/0239_kiot_khung_gio.sql`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-sale-guard.php:44` (giờ mặc định), `hoanganh8389/open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-order.php:266` (chỗ duy nhất chặn: lưu đơn, gồm cả đơn đổi hàng)

## Khác hệ cũ

- OpenPOS chặn trước mọi kiểm tra khác. Kiot kiểm giờ sau khi tính giá đơn, nên giỏ vừa ngoài giờ vừa sai hàng thì báo lỗi hàng trước; cả hai trường hợp đều không ra đơn.
- OpenPOS còn lựa chọn cấm bán trên điện thoại (mặc định cho phép). Kiot chưa có.
- OpenPOS báo lần chặn ra nhóm Zalo kèm tổng tiền đơn. Kiot báo chuông trong ứng dụng, chưa gửi Zalo; nội dung đơn bị chặn nằm trong nhật ký thao tác.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/sale-window.test.ts` | từng phút trong ngày của 6 khung (thường, qua đêm, cả ngày, một phút) khớp hệ cũ |
| R01 | positive | `apps/api/test/khung-gio.test.ts` | khung qua đêm và khung cả ngày |
| R02 | positive | `packages/retail-kernel/test/sale-window.test.ts` | mặc định 06:30 tới 22:15: đúng 06:30 bán được, đúng 22:15 thì hết giờ |
| R02 | positive | `apps/api/test/khung-gio.test.ts` | tính theo giờ Việt Nam: 06:29 chưa bán, 06:30 bán được, 22:14 còn bán, 22:15 hết giờ |
| R03 | negative | `apps/api/test/khung-gio.test.ts` | ngoài giờ: không ra đơn, không trừ tồn, báo khung giờ; mở lại thì bán được; cửa hàng khác không đổi |
| R03 | negative | `apps/web/e2e/thiet-lap-gio.e2e.ts` | khung giờ bán: ngoài giờ thì báo giờ bán, giỏ còn nguyên, không có đơn; về mặc định rồi thu lại được |
| R04 | positive | `apps/api/test/khung-gio.test.ts` | đổi hàng bị chặn và không để lại phiếu trả; trả hàng, thu nợ, tiền QR về vẫn làm được |
| R05 | positive | `apps/api/test/khung-gio.test.ts` | gửi lại đúng khoá của đơn đã ghi trước giờ đóng: trả đơn cũ, không báo ngoài giờ |
| R06 | positive | `apps/api/test/khung-gio.test.ts` | đổi khung: giờ gõ thiếu số 0 vẫn nhận, giờ sai thì báo đúng ô, bỏ trống thì về mặc định; thu ngân và chi nhánh lạ bị từ chối |
| R07 | negative | `apps/api/test/khung-gio.test.ts` | chưa đặt thì 06:30 tới 22:15; biến bán cả ngày chỉ có tác dụng ngoài bản chạy thật và không đè khung đã đặt |
| R08 | positive | `apps/api/test/khung-gio.test.ts` | đơn bị chặn thì phát sự kiện nêu quầy, giờ, khung giờ; quản lý được báo chuông một lần mỗi giờ; lệnh đúng giờ không phát gì |
