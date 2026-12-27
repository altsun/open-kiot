---
silk: bizcity_silk_thread@1
id: retail.shift-cash
title: Ca bán theo quầy và đếm két
intent: Mỗi quầy một ca mở; chốt ca đếm két theo mệnh giá, tiền phải có tính từ đơn trong ca, chênh lệch ghi vào biên bản; cửa hàng có thể bắt buộc mở ca trước khi bán.
keywords: [ca-ban, shift, dem-ket, cash-count, pos]
version: 0.3.0
language: vi
repo: hoanganh8389/open-kiot
commit: 3eaf2afb7c58f194ea6eea4d1905206808e13beb
updated: 2026-12-27
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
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
| R05 | Cửa hàng bật bắt buộc mở ca thì quầy chưa mở ca không bán được (409 SHIFT_REQUIRED); mặc định tắt là ca theo ngày | `apps/api/src/actions/ca.ts#requireShift` · `apps/api/src/ban-hang/lap-don.ts#confirmSale` |
| R06 | Phần khách nợ của đơn trong ca không vào két và không vào hình thức thu nào; ca hiện riêng tổng ghi nợ và số đơn ghi nợ | `packages/retail-kernel/src/shift.ts#shiftNumbers` · `apps/api/src/actions/ca.ts#caCurrentAction` |
| R07 | Đơn chờ tiền QR không vào số liệu ca, kể cả phần đã thu; còn đơn chờ thì chốt ca bị chặn (409 SHIFT_BLOCKED), chốt bất chấp phải ghi lý do và biên bản ghi rõ; đơn đổi trạng thái sau khi chốt không sửa biên bản | `packages/retail-kernel/src/shift.ts#shiftNumbers` · `apps/api/src/actions/ca.ts#caCloseAction` |

## Lịch sử

- 2026-12-27: đọc lại ở 0.3.0 sau khi nguồn đổi (`lap-don.ts` thêm tên người lập); luật không đổi. Ghim lại `3eaf2afb7`.
- 2026-12-27: 0.3.0, thêm R07 — hồi cứu (retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b). Ghim lại `9483c1c8a`; đã đọc lại R01–R06, R05 trỏ sang `lap-don.ts` nơi mã đang nằm.
- 2026-12-27: 0.2.0, thêm R06 — hồi cứu (retrospective) từ hoanganh8389/open-ketoan@c9513eb9dae48f766b0a032d4a9c14f342322d81; không tính là bằng chứng native (UIU-05b). Ghim lại `449e96c31`.

## Ghi công

- gh:H-Joyy — làm ra R06 trong hoanganh8389/open-ketoan@c9513eb9dae48f766b0a032d4a9c14f342322d81
- gh:H-Joyy — làm ra R07 trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R06 | positive | `apps/api/test/ban-no.test.ts` | ca: phần nợ không vào két phải có, hiện riêng số tiền và số đơn ghi nợ |
| R07 | positive | `packages/retail-kernel/test/awaiting.test.ts` | số liệu ca: đơn chờ không vào doanh thu, két, ghi nợ; là việc dở của ca |
| R07 | negative | `apps/api/test/cho-tien.test.ts` | chốt ca khi còn đơn chờ: bị chặn; chốt bất chấp phải ghi lý do; huỷ đơn sau khi ca đã chốt không sửa biên bản |

## Nguồn

- `packages/retail-kernel/src/shift.ts`
- `apps/api/src/actions/ca.ts`
- `db/migrations/0207_kiot_ca_ban.sql`
- `apps/api/src/ban-hang/lap-don.ts`
