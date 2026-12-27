---
silk: bizcity_silk_thread@1
id: retail.unsent-invoice-reminder
title: Nhắc chứng từ trong ngày chưa có hoá đơn
intent: Cửa hàng biết ngay trong ngày còn đơn bán hay phiếu trả nào chưa lên hoá đơn, trước khi hết hạn gửi thuế.
keywords: [nhắc gửi thuế, chưa có hoá đơn, thông báo theo giờ, unsent-invoice-reminder]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: bede8e0886071559170b9f0665b5326029f93e66
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.e-invoice]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-NHAC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Nhắc chứng từ trong ngày chưa có hoá đơn

## Ý định

Cửa hàng biết ngay trong ngày còn đơn bán hay phiếu trả nào chưa lên hoá đơn, trước khi hết hạn gửi thuế.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đếm cùng luật với màn Gửi thuế: lỗi, và còn lại chưa có số; bỏ bill Z và chứng từ không phải gửi | `apps/api/src/hoa-don/doc.ts#unfinishedOf` |
| R02 | Chỉ xét chứng từ của hôm nay, bỏ chứng từ lập trong 15 phút gần nhất; nhắc từ 08 tới 22 giờ | `apps/api/src/hoa-don/nhac.ts#remindUnsent` |
| R03 | Mỗi giờ nhiều nhất một lần nhắc, giao lại không thêm; không còn gì thì không nhắc | `apps/api/src/hoa-don/nhac.ts#remindUnsent` · `apps/api/src/hoa-don/nhac.ts#reminderText` |
| R04 | Chỉ đọc, không gửi gì tới nhà cung cấp; câu nhắc chỉ có số đếm theo chi nhánh, không có tên khách hay tiền | `apps/api/src/hoa-don/nhac.ts#reminderText` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/hoa-don/doc.ts`
- `apps/api/src/hoa-don/nhac.ts`
