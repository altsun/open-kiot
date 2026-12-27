---
silk: bizcity_silk_thread@1
id: retail.min-sale-total
title: Tổng tối thiểu của một đơn bán
intent: Không để đơn 0đ hoặc vài trăm đồng ra khỏi quầy rồi vướng khi gửi thuế; đơn chỉ có hàng tặng thì thu ngân biết phải thêm một món có tiền.
keywords: [đơn tối thiểu, đơn 0 đồng, đơn chỉ có quà, min-sale-total]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: ba8603b0800be23bfe617e3bec17e1270168af02
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.sale-window, retail.bill-z]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-TT); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Tổng tối thiểu của một đơn bán

## Ý định

Không để đơn 0đ hoặc vài trăm đồng ra khỏi quầy rồi vướng khi gửi thuế; đơn chỉ có hàng tặng thì thu ngân biết phải thêm một món có tiền.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tổng thanh toán dưới mức tối thiểu thì không ra đơn, không trừ tồn; mặc định 1.000đ, đặt 0 là tắt | `apps/api/src/khung-gio/tong-toi-thieu.ts#assertMinTotal` |
| R02 | Xét tổng tiền hàng của đơn sau khuyến mại, đổi điểm và voucher cửa hàng; hàng trả đối trừ là cách trả tiền nên không trừ | `apps/api/src/khung-gio/tong-toi-thieu.ts#assertMinTotal` |
| R03 | Gửi lại đúng khoá của đơn đã ghi thì trả đơn cũ dù mức đã nâng | `apps/api/src/khung-gio/tong-toi-thieu.ts#assertMinTotal` |
| R04 | Mức là cài đặt của cửa hàng; chỉ người có quyền sửa cấu hình mới đổi được | `apps/api/src/khung-gio/tong-toi-thieu.ts#minTotalSetAction` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/khung-gio/tong-toi-thieu.ts`
