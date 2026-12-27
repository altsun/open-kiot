---
silk: bizcity_silk_thread@1
id: retail.shop-profile
title: Thông tin và giao diện của cửa hàng ở máy bán
intent: Phiếu đưa cho khách mang đúng tên, địa chỉ và số gọi của nơi bán, và mỗi cửa hàng đổi màu máy bán theo dịp mà không động tới cách bán.
keywords: [thông tin cửa hàng, đầu phiếu, logo trên bill, giao diện máy bán, shop-profile]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: fe1f8bbbc42ea9db7a3b64323180bfb2b5389769
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.sale-receipt]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-TC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Thông tin và giao diện của cửa hàng ở máy bán

## Ý định

Phiếu đưa cho khách mang đúng tên, địa chỉ và số gọi của nơi bán, và mỗi cửa hàng đổi màu máy bán theo dịp mà không động tới cách bán.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Phiếu in theo chi nhánh của quầy bán: ô nào chi nhánh đặt riêng thì dùng ô đó, còn lại theo cả cửa hàng; tên trống thì là tên đã đăng ký | `apps/web/src/model/print/shop.ts#shopAt` |
| R02 | Ô chưa điền thì không in; không bao giờ in số điện thoại hay website mẫu | `apps/web/src/model/print/shop.ts#billShop` |
| R03 | Chữ người dùng nhập được bỏ thẻ và thoát ký tự; logo chỉ nhận địa chỉ https | `apps/api/src/cua-hang/thong-tin-in.ts#shopInfoSetAction` · `apps/web/src/model/print/shop.ts#shopProblem` |
| R04 | Chờ logo tải xong mới in, lâu nhất 3 giây; ảnh hỏng thì bỏ ảnh và vẫn in | `apps/web/src/controller/print/print-bill.ts#waitLogos` |
| R05 | Giao diện chỉ đổi màu, đổi ngay và không động tới giỏ đang làm; ai bán hàng ở chi nhánh cũng chọn được | `apps/api/src/cua-hang/giao-dien.ts#themeSetAction` · `apps/web/src/model/settings/theme.ts#themeCss` |
| R06 | Khoá giao diện lạ hoặc chưa đọc được thì về mặc định | `apps/web/src/model/settings/theme.ts#themeAt` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/web/src/model/print/shop.ts`
- `apps/api/src/cua-hang/thong-tin-in.ts`
- `apps/web/src/controller/print/print-bill.ts`
- `apps/api/src/cua-hang/giao-dien.ts`
- `apps/web/src/model/settings/theme.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-backoffice-rest.php:245` (năm ô, giới hạn độ dài), `hoanganh8389/open-pos@104b3075:react/src/core/receipt.ts:196` (đầu và cuối phiếu), `hoanganh8389/open-pos@104b3075:react/src/features/receipt/printReceipt.ts:80` (chờ logo), `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-shop-theme.php:88` (chín giao diện)

## Khác hệ cũ

- OpenPOS điền sẵn số hotline, giờ mở cửa và website của một công ty. Kiot để trống vì phần mềm dùng cho nhiều cửa hàng.
- OpenPOS lưu mỗi website một bộ. Kiot có bộ chung và bộ riêng từng chi nhánh, kèm địa chỉ.
- OpenPOS tải lại cả trang khi đổi giao diện. Kiot đổi ngay.
- Chưa có: ảnh nền và hiệu ứng động theo dịp, báo cáo chi nhánh nào dùng giao diện nào, chọn kiểu bày đơn giản hay nhiều thông tin.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/web/test/shop-info.test.ts` | tên và địa chỉ theo chi nhánh của quầy; ô chi nhánh bỏ trống thì theo cả cửa hàng |
| R01 | positive | `apps/web/e2e/thiet-lap-cua-hang.e2e.ts` | lưu thông tin chung và riêng chi nhánh: bill xem trước và bill in có đủ; chờ logo tải xong mới in |
| R02 | negative | `apps/web/test/shop-info.test.ts` | tên trống thì là tên đã đăng ký; ô trống không in và không có số mẫu |
| R03 | negative | `apps/api/test/thong-tin-in.test.ts` | dài quá, logo không phải https, chi nhánh lạ, người không có quyền: từ chối, không đổi gì |
| R03 | negative | `apps/web/test/shop-info.test.ts` | phiếu có logo khi đã khai; chữ do người dùng nhập được thoát ký tự |
| R04 | positive | `apps/web/e2e/thiet-lap-cua-hang.e2e.ts` | lưu thông tin chung và riêng chi nhánh: bill xem trước và bill in có đủ; chờ logo tải xong mới in |
| R04 | negative | `apps/web/e2e/thiet-lap-cua-hang.e2e.ts` | logo không tải được thì bill vẫn in, không có ảnh; người chỉ xem không sửa được |
| R05 | positive | `apps/web/e2e/thiet-lap-giao-dien.e2e.ts` | đổi giao diện: hỏi lại, đổi ngay, giỏ còn nguyên, mở lại vẫn giữ, về mặc định được |
| R05 | positive | `apps/api/test/thong-tin-in.test.ts` | giao diện: người bán hàng ở chi nhánh đổi được, không đụng thông tin in; khoá lạ, bản tự bật theo khổ màn và chi nhánh lạ bị từ chối |
| R05 | limit | `apps/web/test/theme.test.ts` | chữ thường, chữ xám, chữ màu nhấn và chữ trên nút đạt tương phản 4,5 ở mọi giao diện |
| R06 | negative | `apps/web/test/theme.test.ts` | theo chi nhánh của quầy; chưa đọc được, chưa chọn hay khoá lạ thì mặc định và không thêm màu nào |
