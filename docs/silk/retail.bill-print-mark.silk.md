---
silk: bizcity_silk_thread@1
id: retail.bill-print-mark
title: Dấu đã in bill và mã QR phần còn nợ
intent: Quầy biết đơn nào chưa in bill cho khách để in bù, và đưa được mã chuyển khoản đúng phần còn nợ của đơn cũ.
keywords: [đã in bill, in lại bill, chưa in, QR phần còn nợ]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: db1fdd98c791cc411ce8ff6e2888f5a97b266df1
updated: 2026-12-28
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-DON-VIEC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Dấu đã in bill và mã QR phần còn nợ

## Ý định

Quầy biết đơn nào chưa in bill cho khách để in bù, và đưa được mã chuyển khoản đúng phần còn nợ của đơn cũ.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mỗi lần in được bill của đơn là một dấu, chỉ thêm, không sửa không xoá; in hỏng thì không có dấu | `apps/api/src/actions/in-bill.ts#salePrintedAction` · `apps/web/src/controller/print/print-jobs.ts#printJobs` |
| R02 | Dấu đã in không đổi đơn, không phát sự kiện; ghi dấu hỏng không làm hỏng việc in | `apps/web/src/model/orders/api.ts#ordersApi` |
| R03 | Lọc đã in hay chưa in do máy chủ làm, số tổng theo đúng bộ lọc | `apps/api/src/actions/ban-hang-doc.ts#saleListAction` |
| R04 | Mã QR phần còn nợ chỉ để khách quét: đúng số còn nợ, không ghi khoản thu nào | `apps/web/src/view/orders/DebtQr.tsx#DebtQr` |

## Khác biệt đã biết

<!-- [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC -->
- R01: OpenPOS giữ một cờ đã in trên phiếu; Kiot giữ từng lần in kèm người in, danh sách hiện số lần.
- R01: dấu ghi khi trình duyệt đã nhận lệnh in. Máy in kẹt giấy hay bấm Huỷ ở hộp in thì vẫn có dấu.
- R04: tiền chuyển theo mã này không tự ghi vào đơn; người bán thu ở hộp Thu nợ.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/don-viec.test.ts` | mỗi lần in một dấu, đếm được; gọi lại cùng khoá không thêm; lọc đã in và chưa in, số tổng theo bộ lọc |
| R01 | negative | `apps/web/test/don-viec.test.ts` | in hỏng thì chưa có dấu, in lại được mới có; mỗi lần in một dấu |
| R02 | positive | `apps/api/test/don-viec.test.ts` | người ngoài chi nhánh và cửa hàng khác không đánh dấu được; dấu không đổi đơn, không phát sự kiện |
| R02 | negative | `apps/web/test/don-viec.test.ts` | máy chủ không nhận dấu thì thôi, không ném lỗi |
| R03 | positive | `apps/api/test/don-viec.test.ts` | mỗi lần in một dấu, đếm được; gọi lại cùng khoá không thêm; lọc đã in và chưa in, số tổng theo bộ lọc |
| R03 | negative | `apps/web/test/don-viec.test.ts` | lọc đã in gửi kèm ở mọi trang; không lọc thì không gửi |
| R04 | positive | `apps/web/e2e/don-viec.e2e.ts` | mã QR phần còn nợ: đúng số tiền và nội dung có mã đơn, chưa ghi khoản thu; từ đó sang thu nợ |
| R04 | negative | `apps/web/e2e/don-viec.e2e.ts` | mã QR phần còn nợ: đúng số tiền và nội dung có mã đơn, chưa ghi khoản thu; từ đó sang thu nợ |

## Nguồn

- `apps/api/src/actions/in-bill.ts`
- `apps/web/src/controller/print/print-jobs.ts`
- `apps/web/src/model/orders/api.ts`
- `apps/api/src/actions/ban-hang-doc.ts`
- `apps/web/src/view/orders/DebtQr.tsx`
