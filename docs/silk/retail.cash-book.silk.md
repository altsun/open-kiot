---
silk: bizcity_silk_thread@1
id: retail.cash-book
title: Sổ quỹ két của cửa hàng
intent: Biết ngay lúc này trong két phải có bao nhiêu tiền mặt: khoản ghi tay cộng trừ từ đầu, tiền bán và hoàn tự cộng trừ từ ngày mở sổ.
keywords: [so-quy, quy-ket, cash-fund, ghi-tay, nop-ngan-hang, ngay-mo-so]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 47264853bae0463c2b104874efb3410e2b98880f
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.shift-cash]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-QUY); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Sổ quỹ két của cửa hàng

## Ý định

Biết ngay lúc này trong két phải có bao nhiêu tiền mặt: khoản ghi tay cộng trừ từ đầu, tiền bán và hoàn tự cộng trừ từ ngày mở sổ.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Số dư bằng tổng tiền vào trừ tổng tiền ra; khoản ghi tay tính từ đầu kể cả trước ngày mở sổ, số tự động chỉ tính từ ngày mở sổ; ngày không phát sinh không có dòng | `packages/retail-kernel/src/quy.ts#cashBook` |
| R02 | Lần đầu xem sổ thì chốt ngày mở sổ là hôm nay; đổi được về quá khứ (kéo theo doanh thu các ngày đó), không đặt ở tương lai | `apps/api/src/quy/nap.ts#openSo` · `apps/api/src/quy/actions.ts#quyCaiDatAction` |
| R03 | Tiền bán và tiền hoàn thuộc ngày lập phiếu thu, phiếu chi theo giờ Việt Nam; chỉ tiền mặt đã trừ thối, không tính QR hay đơn huỷ | `apps/api/src/quy/nap.ts#cashDaily` |
| R04 | Khoản ghi tay thuộc một trong năm loại, số nguyên đồng lớn hơn 0, chia hết cho 1.000, không ghi ngày ở tương lai; nộp ngân hàng ghi tay nằm ở cột nộp, không nằm ở chi khác | `packages/retail-kernel/src/quy.ts#checkFundEntry` · `packages/retail-kernel/src/quy.ts#FUND_ENTRY_TYPES` |
| R05 | Khoản đã ghi không sửa, chỉ xoá mềm một lần, không bắt buộc lý do; thu ngân xem, ghi, xoá và cài đặt được như người dùng OpenPOS | `db/migrations/0250_kiot_quy.sql#kiot_quy_khoan_chi_xoa_mem` · `apps/api/src/quy/actions.ts#quyXoaAction` |
| R06 | Mỗi chi nhánh một sổ, gồm mọi quầy của chi nhánh; cửa hàng một chi nhánh thì không phải chọn, nhiều chi nhánh thì phải chọn, ngoài phạm vi thì 403 | `apps/api/src/quy/nap.ts#fundBranch` |
| R07 | Tình trạng quỹ theo thứ tự: âm, vượt mốc tiền (mặc định 20 triệu), quá số ngày chưa nộp (mặc định 3, tối đa 60), còn lại tốt; chỉ nhắc, không chặn | `packages/retail-kernel/src/quy.ts#fundStatus` |
| R08 | Gửi lại cùng khoá nhận đúng khoản cũ; cửa hàng đang để Open POS ghi thì Kiot chỉ xem; sự kiện mang ledger post hoặc hold cho bên gửi Kế toán, Kiot không tự ghi bút toán | `apps/api/src/quy/actions.ts#quyGhiAction` · `apps/api/src/quy/nap.ts#fundLedger` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@409e54b829c0e402c474083f795c9256b83e159b, hoanganh8389/open-pos@0cbfaaa8

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@409e54b829c0e402c474083f795c9256b83e159b, hoanganh8389/open-pos@0cbfaaa8; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/quy.ts`
- `apps/api/src/quy/nap.ts`
- `apps/api/src/quy/actions.ts`
- `db/migrations/0250_kiot_quy.sql`
