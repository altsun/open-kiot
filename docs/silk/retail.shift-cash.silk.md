---
silk: bizcity_silk_thread@1
id: retail.shift-cash
title: Ca bán theo quầy và đếm két
intent: Mỗi quầy một ca mở; chốt ca đếm két theo mệnh giá, tiền phải có tính từ đơn trong ca, chênh lệch ghi vào biên bản; cửa hàng có thể bắt buộc mở ca trước khi bán.
keywords: [ca-ban, shift, dem-ket, cash-count, pos]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 160078058a842311a6240eb6639d5beb026c5074
updated: 2026-12-27
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
---

<!-- sinh bằng silk.mjs new (việc POS-CA); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Ca bán theo quầy và đếm két

## Ý định

Mỗi quầy một ca mở; chốt ca đếm két theo mệnh giá, tiền phải có tính từ đơn trong ca, chênh lệch ghi vào biên bản; cửa hàng có thể bắt buộc mở ca trước khi bán.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Két phải có bằng tiền đầu ca cộng tiền mặt bán đã trừ thối trừ tiền mặt chi hoàn; đơn huỷ không tính; QR không vào két | `packages/retail-kernel/src/shift.ts#shiftNumbers` · `apps/api/src/actions/ca.ts#caCurrentAction` |
| R02 | Đếm theo mệnh giá 500k đến 1k cộng tiền lẻ khác phải bằng tiền đếm được, lệch thì 400 CASH_COUNT_MISMATCH và không ghi | `packages/retail-kernel/src/shift.ts#cashCountTotal` · `apps/api/src/actions/ca.ts#caCloseAction` |
| R03 | Chênh lệch bằng đếm được trừ phải có, âm là thiếu; biên bản lưu trong ca, gửi lại cùng khoá nhận đúng biên bản, ca đã chốt thì 409 SHIFT_CLOSED | `packages/retail-kernel/src/shift.ts#cashDifference` · `apps/api/src/actions/ca.ts#caCloseAction` |
| R04 | Một quầy chỉ một ca mở, chặn bằng chỉ mục duy nhất ở CSDL; mở lần hai thì 409 SHIFT_ALREADY_OPEN | `db/migrations/0207_kiot_ca_ban.sql#kiot_ca_mot_ca_mo` · `apps/api/src/actions/ca.ts#caOpenAction` |
| R05 | Cửa hàng bật bắt buộc mở ca thì quầy chưa mở ca không bán được (409 SHIFT_REQUIRED); mặc định tắt là ca theo ngày | `apps/api/src/actions/ca.ts#requireShift` · `apps/api/src/actions/ban-hang.ts#saleConfirmAction` |

## Nguồn

- `packages/retail-kernel/src/shift.ts`
- `apps/api/src/actions/ca.ts`
- `db/migrations/0207_kiot_ca_ban.sql`
- `apps/api/src/actions/ban-hang.ts`
