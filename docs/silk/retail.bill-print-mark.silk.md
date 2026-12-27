---
silk: bizcity_silk_thread@1
id: retail.bill-print-mark
title: Dấu đã in bill và mã QR phần còn nợ
intent: Quầy biết đơn nào chưa in bill cho khách để in bù, và đưa được mã chuyển khoản đúng phần còn nợ của đơn cũ.
keywords: [đã in bill, in lại bill, chưa in, QR phần còn nợ]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 57be0d09087262700bd25e07f5068dd791010298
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

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/actions/in-bill.ts`
- `apps/web/src/controller/print/print-jobs.ts`
- `apps/web/src/model/orders/api.ts`
- `apps/api/src/actions/ban-hang-doc.ts`
- `apps/web/src/view/orders/DebtQr.tsx`
