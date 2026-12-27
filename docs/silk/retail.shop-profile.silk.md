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
