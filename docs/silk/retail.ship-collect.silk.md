---
silk: bizcity_silk_thread@1
id: retail.ship-collect
title: Tiền ship thu hộ khách trả cùng đơn
intent: Khách trả tiền ship cùng lúc với tiền hàng; quầy giữ hộ bên giao mà không làm sai doanh thu, thuế và hoá đơn.
keywords: [tiền ship thu hộ, khách trả phí giao hàng, ship trả cùng đơn, giữ hộ tiền giao hàng]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: bb36bc141ac6c7436f8f51b1f6ea13f0a5ae29c7
updated: 2026-12-28
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-SHIP); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Tiền ship thu hộ khách trả cùng đơn

## Ý định

Khách trả tiền ship cùng lúc với tiền hàng; quầy giữ hộ bên giao mà không làm sai doanh thu, thuế và hoá đơn.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tiền ship là tiền giữ hộ bên giao: không vào tổng đơn, thuế, hoá đơn, phần đã thu của đơn hay doanh thu ca | `apps/api/src/ban-hang/tien-ship.ts#takeShip` · `packages/retail-kernel/src/ship.ts#splitShip` |
| R02 | Tiền ship phải thu ngay cùng đơn, cắt từ khoản tiền mặt trước rồi theo thứ tự khoản thu; không ghi nợ, không chờ QR, không dùng voucher | `packages/retail-kernel/src/ship.ts#splitShip` |
| R03 | Chỉ nhận khi cửa hàng bật; mặc định tắt, đổi phải ghi lý do; đổi hàng không thu tiền ship | `apps/api/src/ban-hang/tien-ship.ts#takeShip` |
| R04 | Ca bán tính tiền ship vào két và vào tiền theo hình thức, đồng thời ghi riêng một dòng; đơn chờ bị huỷ thì trả khách cả tiền ship | `packages/retail-kernel/src/shift.ts#shiftNumbers` · `apps/api/src/ban-hang/tien-ship.ts#shipOf` |
| R05 | Bill in tiền ship và số khách trả gồm ship thành dòng riêng; mỗi hình thức gồm cả phần ship; tiền thối bằng khách đưa trừ phải trả trừ ship; ghi nợ thì không in tiền thối | `apps/web/src/model/print/bill.ts#buildBill` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/ban-hang/tien-ship.ts`
- `packages/retail-kernel/src/ship.ts`
- `packages/retail-kernel/src/shift.ts`
- `apps/web/src/model/print/bill.ts`
