---
silk: bizcity_silk_thread@1
id: retail.sale-window
title: Khung giờ được ra đơn bán
intent: Ngoài giờ mở cửa thì quầy không ra được đơn, nên không có đơn lập khống lúc đêm; việc trả hàng, thu nợ và tiền khách đã chuyển vẫn xử lý được.
keywords: [khung giờ bán, giờ mở cửa, ngoài giờ, chặn bán, sale-window]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 4b50df79ebd9d059eb77dc9af8ae4790dc5d8c04
updated: 2026-12-27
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

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/sale-window.ts`
- `apps/api/src/khung-gio/luat.ts`
- `apps/api/src/khung-gio/actions.ts`
